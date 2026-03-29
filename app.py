from flask import Flask, jsonify, render_template
from scraper import fetch_fuel_prices

app = Flask(__name__, template_folder='templates', static_folder='static')

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/prices')
def get_prices():
    return jsonify(fetch_fuel_prices())

if __name__ == '__main__':
    app.run(debug=True)