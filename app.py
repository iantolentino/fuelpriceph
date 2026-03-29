from flask import Flask, jsonify, render_template
from scraper import fetch_fuel_prices, save_prices

app = Flask(__name__)

@app.route('/')
def index(): return render_template('index.html')

@app.route('/api/prices')
def get_prices():
    data = fetch_fuel_prices()
    save_prices(data)
    return jsonify(data)

if __name__ == '__main__':
    app.run(debug=True, port=5000)