from datetime import datetime, timedelta, date
from typing import Optional


def resolve_date_range(
    preset: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
) -> tuple[Optional[datetime], Optional[datetime]]:
    """
    Turns a quick-filter keyword or explicit from/to dates into a concrete
    [start, end) UTC datetime range. Returns (None, None) for "all_time" or
    when nothing is specified -- callers should treat that as "no filter".

    Presets: today, yesterday, week, month, year, all_time, custom
    """
    now = datetime.utcnow()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    if preset == "today":
        return today_start, today_start + timedelta(days=1)
    if preset == "yesterday":
        return today_start - timedelta(days=1), today_start
    if preset == "week":
        start = today_start - timedelta(days=today_start.weekday())
        return start, today_start + timedelta(days=1)
    if preset == "month":
        start = today_start.replace(day=1)
        return start, today_start + timedelta(days=1)
    if preset == "year":
        start = today_start.replace(month=1, day=1)
        return start, today_start + timedelta(days=1)
    if preset == "all_time":
        return None, None
    if preset == "custom" or (date_from or date_to):
        start = datetime.combine(date_from, datetime.min.time()) if date_from else None
        end = (datetime.combine(date_to, datetime.min.time()) + timedelta(days=1)) if date_to else None
        return start, end

    return None, None
