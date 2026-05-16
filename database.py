import sqlite3
import json

DB_NAME = 'schedule.db'

def init_db():
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()
    
    # Врачи
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS doctors (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            last_name TEXT NOT NULL,
            first_name TEXT NOT NULL,
            patronymic TEXT,
            role TEXT,
            color TEXT
        )
    ''')
    
    # График: год-месяц, день, колонка, doctor_id
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS schedule (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            year INTEGER NOT NULL,
            month INTEGER NOT NULL,
            day INTEGER NOT NULL,
            column_index INTEGER NOT NULL,
            doctor_id INTEGER,
            FOREIGN KEY(doctor_id) REFERENCES doctors(id)
        )
    ''')
    
    conn.commit()
    conn.close()

def get_all_doctors():
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()
    cursor.execute('SELECT id, last_name, first_name, patronymic, role, color FROM doctors')
    rows = cursor.fetchall()
    conn.close()
    doctors = []
    for row in rows:
        doctors.append({
            'id': row[0],
            'last_name': row[1],
            'first_name': row[2],
            'patronymic': row[3],
            'role': row[4],
            'color': row[5],
            'full_name': f"{row[1]} {row[2][0]}.{row[3][0] if row[3] else ''}."
        })
    return doctors

def add_doctor(last_name, first_name, patronymic, role, color):
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO doctors (last_name, first_name, patronymic, role, color)
        VALUES (?, ?, ?, ?, ?)
    ''', (last_name, first_name, patronymic, role, color))
    conn.commit()
    conn.close()

def delete_doctor(doctor_id):
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()
    cursor.execute('DELETE FROM doctors WHERE id = ?', (doctor_id,))
    cursor.execute('UPDATE schedule SET doctor_id = NULL WHERE doctor_id = ?', (doctor_id,))
    conn.commit()
    conn.close()

def get_schedule(year, month):
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()
    cursor.execute('''
        SELECT day, column_index, doctor_id FROM schedule
        WHERE year = ? AND month = ?
    ''', (year, month))
    rows = cursor.fetchall()
    conn.close()
    schedule = {}
    for day, col, doc_id in rows:
        if day not in schedule:
            schedule[day] = {}
        schedule[day][col] = doc_id
    return schedule

def save_schedule(year, month, day, column_index, doctor_id):
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()
    cursor.execute('''
        DELETE FROM schedule WHERE year = ? AND month = ? AND day = ? AND column_index = ?
    ''', (year, month, day, column_index))
    if doctor_id:
        cursor.execute('''
            INSERT INTO schedule (year, month, day, column_index, doctor_id)
            VALUES (?, ?, ?, ?, ?)
        ''', (year, month, day, column_index, doctor_id))
    conn.commit()
    conn.close()

def clear_schedule(year, month):
    conn = sqlite3.connect(DB_NAME)
    cursor = conn.cursor()
    cursor.execute('DELETE FROM schedule WHERE year = ? AND month = ?', (year, month))
    conn.commit()
    conn.close()