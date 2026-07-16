import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).parent
SESSION_DIR = BASE_DIR / "session"   # persistent browser profile
OUTPUT_DIR = BASE_DIR / "output"
SCRAPED_IDS_FILE = BASE_DIR / "scraped_ids.json"

SESSION_DIR.mkdir(exist_ok=True)
OUTPUT_DIR.mkdir(exist_ok=True)

# ---------- Facebook credentials ----------
FB_EMAIL = os.getenv("FB_EMAIL", "")
FB_PASSWORD = os.getenv("FB_PASSWORD", "")
FB_LOCATION = os.getenv("FB_LOCATION", "")  # e.g. "bogota"

# ---------- Scraping limits ----------
MAX_LISTINGS_PER_QUERY = int(os.getenv("MAX_LISTINGS_PER_QUERY", "60"))
MAX_DETAIL_PAGES = int(os.getenv("MAX_DETAIL_PAGES", "150"))
HEADLESS = os.getenv("HEADLESS", "false").lower() == "true"

# Delays between requests (seconds)
MIN_DELAY = 2.5
MAX_DELAY = 6.0

# ---------- iPhone models to track ----------
IPHONE_MODELS = [
    "iPhone X",
    "iPhone XS",
    "iPhone XS Max",
    "iPhone XR",
    "iPhone 11",
    "iPhone 11 Pro",
    "iPhone 11 Pro Max",
    "iPhone 12",
    "iPhone 12 Mini",
    "iPhone 12 Pro",
    "iPhone 12 Pro Max",
    "iPhone 13",
    "iPhone 13 Mini",
    "iPhone 13 Pro",
    "iPhone 13 Pro Max",
    "iPhone 14",
    "iPhone 14 Plus",
    "iPhone 14 Pro",
    "iPhone 14 Pro Max",
    "iPhone 15",
    "iPhone 15 Plus",
    "iPhone 15 Pro",
    "iPhone 15 Pro Max",
    "iPhone 16",
    "iPhone 16 Plus",
    "iPhone 16 Pro",
    "iPhone 16 Pro Max",
]

# Queries to run in sequence (covers all models)
SEARCH_QUERIES = [
    "iphone X",
    "iphone XS",
    "iphone XR",
    "iphone 11",
    "iphone 12",
    "iphone 13",
    "iphone 14",
    "iphone 15",
    "iphone 16",
]

# Chrome user agent (Windows)
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
