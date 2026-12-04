import inspect
from dataclasses import dataclass
from typing import get_type_hints

from pydantic import ConfigDict, create_model

from .risk import Risk


@dataclass
class ToolResult:
    text: str
    cards: list | None = None
    untrusted: bool = False

    def data(self):
        return {"text": self.text, "cards": self.cards or [], "untrusted": self.untrusted}


@dataclass
class Tool:
    name: str
    risk: Risk
    scope: str
    description: str
    fn: object
    model: object

    def schema(self):
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.model.model_json_schema(),
            },
        }

    def arguments(self, values):
        return self.model.model_validate(values).model_dump()


TOOLS: dict[str, Tool] = {}


def tool(name: str, risk: Risk, scope: str, description: str):
    def register(fn):
        if name in TOOLS:
            raise ValueError(f"Duplicate tool: {name}")
        hints = get_type_hints(fn)
        fields = {}
        for key, param in inspect.signature(fn).parameters.items():
            if key == "ctx":
                continue
            fields[key] = (hints[key], ... if param.default is inspect.Parameter.empty else param.default)
        model = create_model(f"{name}_arguments", __config__=ConfigDict(extra="forbid", strict=True), **fields)
        TOOLS[name] = Tool(name, risk, scope, description, fn, model)
        return fn

    return register


def load_tools():
    from .tools import browser, files, notes, pdf, productivity, screen, system, web  # noqa: F401
