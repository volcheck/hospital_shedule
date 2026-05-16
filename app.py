from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
import database

app = Flask(__name__)
CORS(app)

database.init_db()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/doctors', methods=['GET'])
def get_doctors():
    return jsonify(database.get_all_doctors())

@app.route('/api/doctors', methods=['POST'])
def add_doctor():
    data = request.json
    database.add_doctor(
        data['last_name'],
        data['first_name'],
        data['patronymic'],
        data['role'],
        data['color']
    )
    return jsonify({'status': 'ok'})

@app.route('/api/doctors/<int:doctor_id>', methods=['DELETE'])
def remove_doctor(doctor_id):
    database.delete_doctor(doctor_id)
    return jsonify({'status': 'ok'})

@app.route('/api/schedule', methods=['GET'])
def get_schedule():
    year = int(request.args.get('year'))
    month = int(request.args.get('month'))
    return jsonify(database.get_schedule(year, month))

@app.route('/api/schedule', methods=['POST'])
def set_schedule():
    data = request.json
    database.save_schedule(
        data['year'], data['month'], data['day'], 
        data['column_index'], data['doctor_id']
    )
    return jsonify({'status': 'ok'})

@app.route('/api/schedule/clear', methods=['POST'])
def clear_schedule():
    data = request.json
    database.clear_schedule(data['year'], data['month'])
    return jsonify({'status': 'ok'})

if __name__ == '__main__':
    app.run(debug=True)