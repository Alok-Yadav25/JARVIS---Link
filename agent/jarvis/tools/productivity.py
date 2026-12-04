"""Bounded local utilities exposed to Groq through the existing approval executor."""

import ast
import asyncio
import csv
import math
import operator
import os
from datetime import UTC, datetime
from itertools import islice

from ..registry import ToolResult, tool
from ..risk import Risk


def arithmetic(expression):
    if not expression.strip() or len(expression) > 300:
        raise ValueError("Use an arithmetic expression under 300 characters")
    try:
        tree = ast.parse(expression, mode="eval")
    except (SyntaxError, RecursionError) as exc:
        raise ValueError("Use numbers, parentheses and arithmetic operators only") from exc
    if sum(1 for _ in ast.walk(tree)) > 64:
        raise ValueError("Expression is too complex")
    binary = {
        ast.Add: operator.add,
        ast.Sub: operator.sub,
        ast.Mult: operator.mul,
        ast.Div: operator.truediv,
        ast.FloorDiv: operator.floordiv,
        ast.Mod: operator.mod,
        ast.Pow: operator.pow,
    }

    def visit(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            value = node.value
            if abs(value) > 1e15:
                raise ValueError("Numeric inputs must be at most 10^15")
        elif isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            value = visit(node.operand) * (-1 if isinstance(node.op, ast.USub) else 1)
        elif isinstance(node, ast.BinOp) and type(node.op) in binary:
            left, right = visit(node.left), visit(node.right)
            if isinstance(node.op, ast.Pow) and (abs(right) > 12 or right != int(right)):
                raise ValueError("Powers require an integer exponent between -12 and 12")
            value = binary[type(node.op)](left, right)
        else:
            raise ValueError("Names, function calls, code and attributes are not allowed")
        if not math.isfinite(value) or abs(value) > 1e100:
            raise ValueError("Result is outside the supported numeric range")
        return value

    try:
        return visit(tree.body)
    except (ArithmeticError, OverflowError) as exc:
        raise ValueError("Arithmetic is undefined or outside the supported range") from exc


@tool(
    "calculate",
    Risk.SAFE,
    "productivity",
    "Calculate numeric arithmetic without executing code; supports + - * / // % **",
)
async def calculate(ctx, expression: str) -> ToolResult:
    result = arithmetic(expression)
    return ToolResult(f"{expression} = {result:.12g}")


UNITS = {
    "mm": ("length", 0.001),
    "cm": ("length", 0.01),
    "m": ("length", 1),
    "km": ("length", 1000),
    "in": ("length", 0.0254),
    "ft": ("length", 0.3048),
    "mi": ("length", 1609.344),
    "g": ("mass", 0.001),
    "kg": ("mass", 1),
    "lb": ("mass", 0.45359237),
    "oz": ("mass", 0.028349523125),
    "s": ("time", 1),
    "min": ("time", 60),
    "h": ("time", 3600),
    "day": ("time", 86400),
    "b": ("data", 1),
    "kb": ("data", 1000),
    "mb": ("data", 1e6),
    "gb": ("data", 1e9),
    "kib": ("data", 1024),
    "mib": ("data", 1024**2),
    "gib": ("data", 1024**3),
}


@tool(
    "convert_units",
    Risk.SAFE,
    "productivity",
    "Convert length, mass, time or bytes using unit symbols mm cm m km in ft mi g kg lb oz s min h day B KB MB GB KiB MiB GiB; not currencies",
)
async def convert_units(ctx, value: float, from_unit: str, to_unit: str) -> ToolResult:
    source, target = UNITS.get(from_unit.lower()), UNITS.get(to_unit.lower())
    if not source or not target or source[0] != target[0]:
        raise ValueError("Use supported units in the same dimension; currency conversion is unavailable")
    if not math.isfinite(value) or abs(value) > 1e15:
        raise ValueError("Use a finite value at most 10^15")
    converted = value * source[1] / target[1]
    return ToolResult(f"{value:.12g} {from_unit} = {converted:.12g} {to_unit}")


@tool(
    "list_folder",
    Risk.SAFE,
    "files",
    "List up to 100 visible files/folders in one allowed directory; scans at most 500 entries",
)
async def list_folder(ctx, path: str, limit: int = 30) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    if not target.is_dir() or not 1 <= limit <= 100:
        raise ValueError("Choose a folder and a limit between 1 and 100")

    def scan():
        items = []
        with os.scandir(target) as entries:
            for item in islice(entries, 500):
                if item.name.startswith(".") or item.is_symlink():
                    continue
                try:
                    safe = ctx.sandbox.resolve(item.path)
                    items.append({"name": safe.name, "path": str(safe), "kind": "folder" if safe.is_dir() else "file"})
                except (OSError, PermissionError):
                    continue
        return sorted(items, key=lambda item: item["name"].casefold())[:limit]

    items = await asyncio.to_thread(scan)
    return ToolResult(
        f"Showing {len(items)} items from the first 500 directory entries.", [{"type": "files", "items": items}], True
    )


@tool(
    "file_info",
    Risk.SAFE,
    "files",
    "Read name, file size and modification time for an allowed file/folder without reading content",
)
async def file_info(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    stat = target.stat()
    values = {
        "Name": target.name,
        "Kind": "folder" if target.is_dir() else "file",
        "Bytes": stat.st_size,
        "Modified UTC": datetime.fromtimestamp(stat.st_mtime, UTC).isoformat(),
    }
    return ToolResult(str(values), [{"type": "status", "values": values}], True)


@tool(
    "create_folder",
    Risk.LOW,
    "files",
    "Create one new folder inside an existing allowed parent; never overwrite or recursively create parents",
)
async def create_folder(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path, exists=False)
    ctx.sandbox.resolve(str(target.parent))
    target.mkdir(exist_ok=False)
    return ToolResult(f"Created folder {target.name}.")


@tool(
    "analyze_csv",
    Risk.SAFE,
    "files",
    "Summarize a CSV with at most 5000 rows and 40 columns, up to 2 MB; formulas are never executed",
)
async def analyze_csv(ctx, path: str) -> ToolResult:
    target = ctx.sandbox.resolve(path)
    if target.suffix.lower() != ".csv" or target.stat().st_size > 2_000_000:
        raise ValueError("Choose a CSV file up to 2 MB")

    def analyze():
        with target.open(encoding="utf-8-sig", errors="replace", newline="") as source:
            reader = csv.reader(source)
            headers = next(reader, [])
            if not headers or len(headers) > 40:
                raise ValueError("CSV needs a header and at most 40 columns")
            stats = [{"name": name[:100], "missing": 0, "numbers": []} for name in headers]
            count = 0
            for row in reader:
                count += 1
                if count > 5000:
                    raise ValueError("CSV exceeds 5000 rows; split it into smaller files")
                if len(row) > len(headers):
                    raise ValueError("CSV row has more fields than the header")
                for index, item in enumerate(stats):
                    value = row[index].strip() if index < len(row) else ""
                    if not value:
                        item["missing"] += 1
                    try:
                        number = float(value)
                        if math.isfinite(number) and abs(number) <= 1e100:
                            item["numbers"].append(number)
                    except ValueError:
                        pass
            lines = [f"{target.name}: {count} rows, {len(headers)} columns."]
            for item in stats:
                values = item["numbers"]
                detail = f"{item['name']}: {item['missing']} missing, {len(values)} numeric"
                if values:
                    detail += (
                        f", min {min(values):.8g}, max {max(values):.8g}, mean {math.fsum(values) / len(values):.8g}"
                    )
                lines.append(detail)
            return "\n".join(lines)

    text = await asyncio.to_thread(analyze)
    return ToolResult(text, [{"type": "document", "title": target.name, "text": text}], True)


@tool(
    "text_statistics",
    Risk.SAFE,
    "productivity",
    "Count words, characters and lines in supplied text up to 24000 characters",
)
async def text_statistics(ctx, text: str) -> ToolResult:
    if len(text) > 24000:
        raise ValueError("Use text under 24000 characters")
    values = {"Words": len(text.split()), "Characters": len(text), "Lines": len(text.splitlines())}
    return ToolResult(str(values), [{"type": "status", "values": values}])
