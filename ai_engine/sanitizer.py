import re

_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
    (re.compile(r"\b(?:\d[ -]*?){13,19}\b"), "[REDACTED_CARD]"),
    (re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b"), "[REDACTED_IBAN]"),
    (re.compile(r"(?i)(bearer\s+[a-z0-9\-._~+/]+=*|api[_-]?key\s*[:=]\s*\S+|password\s*[:=]\s*\S+)"), "[REDACTED_SECRET]"),
]


def sanitize_text(text: str) -> str:
    """Redact PII, payment card numbers, IBANs, and credentials before AI processing."""
    cleaned = text or ""
    for pattern, replacement in _PATTERNS:
        cleaned = pattern.sub(replacement, cleaned)
    return cleaned.strip()
