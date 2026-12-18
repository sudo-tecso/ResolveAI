import argparse
import sys

from app.services.embedding_service import EmbeddingService


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Batch backfill Sentence Transformers embeddings into Supabase pgvector."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview eligible records and changes without writing embeddings.",
    )
    parser.add_argument(
        "--retries",
        type=int,
        default=3,
        help="Maximum retry attempts per record on transient errors (default: 3).",
    )
    args = parser.parse_args(argv)

    report = EmbeddingService.backfill_all(
        dry_run=args.dry_run,
        max_retries=args.retries,
        progress_cb=lambda msg: print(msg, flush=True),
    )
    print(
        f"\nSummary (dry_run={report.dry_run}): scanned={report.total_scanned}, "
        f"eligible={report.eligible_count}, indexed={report.indexed_count}, "
        f"unchanged={report.skipped_unchanged}, ineligible={report.skipped_ineligible}, "
        f"failed={report.failed_count}"
    )
    return 1 if report.failed_count > 0 else 0


if __name__ == "__main__":
    sys.exit(main())
