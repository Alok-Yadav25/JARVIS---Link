"""Honest, offline text-routing benchmark. No LLM, STT, network or OS actions are measured."""

import argparse
import json
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent"))
from jarvis.registry import TOOLS, load_tools
from jarvis.router import fast_route


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=Path("eval/results.json"))
    options = parser.parse_args()
    load_tools()
    metrics, failures = [], []
    for file in sorted(Path(__file__).parent.glob("commands_*.jsonl")):
        rows = [json.loads(line) for line in file.read_text(encoding="utf-8").splitlines() if line]
        times, correct, valid, routed = [], 0, 0, 0
        for row in rows:
            start = time.perf_counter_ns()
            intent = fast_route(row["text"])
            times.append((time.perf_counter_ns() - start) / 1e6)
            actual = {"tool": intent.tool, "args": intent.args} if intent else {"tool": None, "args": {}}
            expected = {"tool": row["tool"], "args": row["args"]}
            correct += actual == expected
            if actual != expected:
                failures.append(
                    {"language": row["language"], "text": row["text"], "expected": expected, "actual": actual}
                )
            if intent:
                routed += 1
                try:
                    TOOLS[intent.tool].arguments(intent.args)
                    valid += 1
                except (ValueError, KeyError):
                    pass
        metrics.append(
            {
                "language": rows[0]["language"],
                "count": len(rows),
                "intent_accuracy": correct / len(rows),
                "schema_validity": valid / routed if routed else 0,
                "routed": routed,
                "p50_ms": statistics.median(times),
                "p95_ms": sorted(times)[int(len(times) * 0.95) - 1],
                "tool_success": None,
                "end_to_end_latency": None,
                "groq_calls": 0,
            }
        )
    data = {
        "scope": "Synthetic text-only deterministic routing; no speech, live tools or LLM evaluation.",
        "metrics": metrics,
        "failures": failures,
    }
    options.output.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("| Language | Cases | Intent accuracy | Schema valid | Route p50 ms | Route p95 ms | Groq calls |")
    print("|---|---:|---:|---:|---:|---:|---:|")
    for m in metrics:
        print(
            f"| {m['language']} | {m['count']} | {m['intent_accuracy']:.1%} | {m['schema_validity']:.1%} | {m['p50_ms']:.4f} | {m['p95_ms']:.4f} | 0 |"
        )
    print("\nTool-call success and end-to-end latency: NOT MEASURED. See pytest/Playwright for local execution checks.")
    print(f"Failures: {len(failures)}. Details: {options.output}")


if __name__ == "__main__":
    run()
