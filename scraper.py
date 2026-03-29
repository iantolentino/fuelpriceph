import requests
from bs4 import BeautifulSoup
import re, urllib3
from datetime import datetime

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

class FuelScraper:
    def __init__(self):
        self.url = "https://gaswatchph.com/"
        self.headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

    def get_latest(self):
        # Default empty data to prevent 500 errors
        data = {"diesel": 0.0, "regular": 0.0, "premium": 0.0, "source": "Searching...", "status": "failed"}
        
        try:
            res = requests.get(self.url, headers=self.headers, timeout=10, verify=False)
            if res.status_code == 200:
                soup = BeautifulSoup(res.text, 'html.parser')
                text = soup.get_text(separator='|', strip=True)

                # Extraction Logic
                data["diesel"] = self.extract(r'Diesel[^\d]{1,25}(\d{2,3}\.\d{2})', text)
                data["regular"] = self.extract(r'(?:Regular|91)[^\d]{1,25}(\d{2,3}\.\d{2})', text)
                data["premium"] = self.extract(r'(?:Premium|95)[^\d]{1,25}(\d{2,3}\.\d{2})', text)
                
                if data["diesel"] > 0:
                    data["status"] = "success"
                    data["source"] = "GasWatch Live"
                else:
                    data["source"] = "Site Layout Changed"
            else:
                data["source"] = f"HTTP Error {res.status_code}"
        except Exception as e:
            data["source"] = "Connection Blocked"
            
        data["time"] = datetime.now().strftime("%I:%M %p")
        return data

    def extract(self, pattern, text):
        try:
            match = re.search(pattern, text, re.I)
            return float(match.group(1)) if match else 0.0
        except: return 0.0

def fetch_fuel_prices():
    return FuelScraper().get_latest()