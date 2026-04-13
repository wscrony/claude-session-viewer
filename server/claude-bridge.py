"""
Claude CLI Bridge — long-lived process that accepts JSON queries on stdin
and returns JSON responses on stdout.

Protocol:
  → stdin:  {"question": "...", "context": "..."}\n
  ← stdout: {"answer": "..."}\n

Requires: Claude Code CLI installed and authenticated (`claude` command available).
"""

import sys
import json
import subprocess


def ask_claude(prompt: str) -> str:
    """Call Claude CLI as subprocess"""
    try:
        result = subprocess.run(
            ["claude", "-p", prompt, "--model", "haiku"],
            capture_output=True,
            text=True,
            timeout=30,
        )
        if result.returncode == 0:
            return result.stdout.strip()
        return f"Error: {result.stderr.strip()}"
    except FileNotFoundError:
        return "Error: claude CLI not found. Install Claude Code first."
    except subprocess.TimeoutExpired:
        return "Error: query timed out (30s)"
    except Exception as e:
        return f"Error: {str(e)}"


def handle_query(data: dict) -> dict:
    question = data.get("question", "")
    context = data.get("context", "")

    prompt = f"""You are an assistant analyzing Claude Code sessions for a developer. Answer concisely in Korean.

Context:
{context}

Question: {question}"""

    answer = ask_claude(prompt)
    return {"answer": answer}


def main():
    print(json.dumps({"status": "ready"}), flush=True)

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            data = json.loads(line)
            result = handle_query(data)
            print(json.dumps(result, ensure_ascii=False), flush=True)
        except json.JSONDecodeError:
            print(json.dumps({"answer": "Invalid JSON input"}), flush=True)
        except Exception as e:
            print(json.dumps({"answer": f"Bridge error: {str(e)}"}), flush=True)


if __name__ == "__main__":
    main()
