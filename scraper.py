import requests
from bs4 import BeautifulSoup
import re, urllib3
from datetime import datetime

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

class FuelIntelligence:
    def __init__(self):
        self.url = "https://www.zigwheels.ph/fuel-price"
        self.headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }

    def fetch_live_adjusted(self):
        try:
            res = requests.get(self.url, headers=self.headers, timeout=10, verify=False)
            res.raise_for_status()
            soup = BeautifulSoup(res.text, 'html.parser')
            text = soup.get_text(separator='|', strip=True)

            # Extract current base prices
            diesel_base = self.extract(r'Diesel[^\d]{1,30}(\d{2,3}\.\d{2})', text)
            reg91_base  = self.extract(r'(?:Regular|91)[^\d]{1,30}(\d{2,3}\.\d{2})', text)
            prem95_base = self.extract(r'(?:Premium|95)[^\d]{1,30}(\d{2,3}\.\d{2})', text)

            if diesel_base == 0:
                return {"status": "failed", "source": "Scrape Error"}

            # APPLY THE +30.00 ADJUSTMENT FOR 2026 POSTED RATES
            return {
                "diesel": diesel_base + 30.0,
                "regular": reg91_base + 30.0,
                "premium": prem95_base + 30.0,
                "source": "ZIGWHEELS LIVE (+30.00 ADJ)",
                "time": datetime.now().strftime("%I:%M %p"),
                "status": "success"
            }
        except Exception as e:
            return {"status": "failed", "source": str(e), "diesel": 0, "regular": 0, "premium": 0}

    def extract(self, pattern, text):
        match = re.search(pattern, text, re.I)
        return float(match.group(1)) if match else 0.0

def fetch_fuel_prices():
    return FuelIntelligence().fetch_live_adjusted()