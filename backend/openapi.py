"""Write the API's description, which the frontend's types come from.

`uv run -m backend.openapi --check` fails if the saved copy is out of date.
"""

import json
import sys

from backend.config import ROOT
from backend.main import app

SAVED = ROOT / "frontend" / "openapi.json"


def main() -> None:
    """Save the description, or compare it with the saved one."""
    current = app.openapi()
    if "--check" in sys.argv:
        if json.loads(SAVED.read_text(encoding="utf-8")) != current:
            sys.exit("The API has changed. Run `npm run types`.")
        return
    SAVED.write_text(json.dumps(current, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
