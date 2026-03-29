from flask import Flask, jsonify, render_template
from scraper import fetch_fuel_prices

app = Flask(__name__)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/prices')
def get_prices():
    # We always return 200 now to stop the "Failed to Load Resource" error
    data = fetch_fuel_prices()
    return jsonify(data)

if __name__ == '__main__':
    app.run(debug=True, port=5000)