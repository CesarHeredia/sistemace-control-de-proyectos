import eel
import sqlite3
import os
import sys
import pandas as pd
import zipfile
import io
import json
import random

# Rutas compatibles tanto en desarrollo como empaquetado (PyInstaller)
if getattr(sys, 'frozen', False):
    BUNDLE_DIR = sys._MEIPASS
    DATA_DIR = os.path.join(
        os.environ.get('LOCALAPPDATA', os.path.expanduser('~')),
        'SistemaEscolarIndonesia'
    )
else:
    BUNDLE_DIR = os.path.dirname(os.path.abspath(__file__))
    DATA_DIR = BUNDLE_DIR

os.makedirs(DATA_DIR, exist_ok=True)
UPLOADS_DIR = os.path.join(DATA_DIR, 'uploads')
RESPALDOS_DIR = os.path.join(DATA_DIR, 'respaldos')
EXPORTACIONES_DIR = os.path.join(DATA_DIR, 'exportaciones')

def resolve_data_path(rel_or_abs):
    if not rel_or_abs:
        return ''
    if os.path.isabs(rel_or_abs):
        return rel_or_abs
    return os.path.join(DATA_DIR, rel_or_abs)

# Inicializar Eel apuntando a los archivos HTML/JS/CSS empaquetados
eel.init(BUNDLE_DIR)

# Conexión a la base de datos en carpeta escribible del usuario
DB_FILE = os.path.join(DATA_DIR, 'colegio.db')

def get_conn():
    """Abre una conexión con timeout y WAL mode para evitar 'database locked'."""
    conn = sqlite3.connect(DB_FILE, timeout=30, check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA busy_timeout=30000")
    return conn

def init_db():
    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            nivel TEXT NOT NULL
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS alumnos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cedula TEXT UNIQUE NOT NULL,
            nombre TEXT NOT NULL,
            apellido TEXT NOT NULL,
            nivel TEXT NOT NULL,
            estado TEXT DEFAULT 'Activo',
            tipo TEXT DEFAULT 'Regular',
            ingreso_periodo TEXT,
            direccion TEXT,
            ciudad TEXT,
            estado_residencia TEXT,
            telefono_casa TEXT
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS notas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alumno_id INTEGER NOT NULL,
            periodo TEXT NOT NULL,
            archivo_nombre TEXT NOT NULL,
            archivo_ruta TEXT NOT NULL,
            FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS familiares (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alumno_id INTEGER NOT NULL,
            nombre TEXT NOT NULL,
            apellido TEXT NOT NULL,
            cedula TEXT,
            telefono TEXT,
            parentesco TEXT DEFAULT 'Padre/Madre',
            FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE
        )
    ''')
    # Migrations
    for col_def in [
        "ALTER TABLE notas ADD COLUMN anio TEXT",
        "ALTER TABLE alumnos ADD COLUMN tipo TEXT DEFAULT 'Regular'",
        "ALTER TABLE alumnos ADD COLUMN ingreso_periodo TEXT",
        "ALTER TABLE alumnos ADD COLUMN direccion TEXT",
        "ALTER TABLE alumnos ADD COLUMN ciudad TEXT",
        "ALTER TABLE alumnos ADD COLUMN estado_residencia TEXT",
        "ALTER TABLE alumnos ADD COLUMN telefono_casa TEXT",
        "ALTER TABLE usuarios ADD COLUMN pregunta_1 TEXT",
        "ALTER TABLE usuarios ADD COLUMN respuesta_1 TEXT",
        "ALTER TABLE usuarios ADD COLUMN pregunta_2 TEXT",
        "ALTER TABLE usuarios ADD COLUMN respuesta_2 TEXT",
        "ALTER TABLE usuarios ADD COLUMN pregunta_3 TEXT",
        "ALTER TABLE usuarios ADD COLUMN respuesta_3 TEXT",
        "ALTER TABLE usuarios ADD COLUMN gmail TEXT",
        "ALTER TABLE alumnos ADD COLUMN repitiente INTEGER DEFAULT 0",
    ]:
        try:
            cursor.execute(col_def)
        except sqlite3.OperationalError:
            pass

    # Tabla de configuración general (carpeta de nube, etc.)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS configuracion (
            clave TEXT PRIMARY KEY,
            valor TEXT
        )
    ''')

    # Crear o inicializar cuenta admin si no existe
    cursor.execute("SELECT id FROM usuarios WHERE nivel = 'admin'")
    if not cursor.fetchone():
        # Verificar si hay un usuario con nombre 'admin'
        cursor.execute("SELECT id FROM usuarios WHERE username = 'admin'")
        existing_admin = cursor.fetchone()
        if existing_admin:
            cursor.execute("""
                UPDATE usuarios SET 
                    nivel = 'admin',
                    pregunta_1 = COALESCE(pregunta_1, '¿CUÁL ES TU COLOR FAVORITO?'),
                    respuesta_1 = COALESCE(respuesta_1, 'AZUL'),
                    pregunta_2 = COALESCE(pregunta_2, '¿CUÁL ES TU CIUDAD DE NACIMIENTO?'),
                    respuesta_2 = COALESCE(respuesta_2, 'CARACAS'),
                    pregunta_3 = COALESCE(pregunta_3, '¿CUÁL ES EL NOMBRE DE TU PRIMERA MASCOTA?'),
                    respuesta_3 = COALESCE(respuesta_3, 'LUCAS')
                WHERE id = ?
            """, (existing_admin[0],))
        else:
            cursor.execute("""
                INSERT INTO usuarios (username, password, nivel, pregunta_1, respuesta_1, pregunta_2, respuesta_2, pregunta_3, respuesta_3)
                VALUES ('admin', 'admin', 'admin',
                        '¿CUÁL ES TU COLOR FAVORITO?', 'AZUL',
                        '¿CUÁL ES TU CIUDAD DE NACIMIENTO?', 'CARACAS',
                        '¿CUÁL ES EL NOMBRE DE TU PRIMERA MASCOTA?', 'LUCAS')
            """)

    # Garantizar que usuarios antiguos tengan preguntas por defecto
    cursor.execute("""
        UPDATE usuarios SET 
            pregunta_1 = '¿CUÁL ES TU COLOR FAVORITO?',
            respuesta_1 = 'AZUL',
            pregunta_2 = '¿CUÁL ES TU CIUDAD DE NACIMIENTO?',
            respuesta_2 = 'CARACAS',
            pregunta_3 = '¿CUÁL ES EL NOMBRE DE TU PRIMERA MASCOTA?',
            respuesta_3 = 'LUCAS'
        WHERE pregunta_1 IS NULL OR pregunta_1 = ''
    """)

    try:
        cursor.execute("UPDATE usuarios SET nivel = 'primaria_prescolar' WHERE nivel IN ('primaria', 'prescolar')")
    except Exception:
        pass
    conn.commit()
    conn.close()
    
    if not os.path.exists(UPLOADS_DIR):
        os.makedirs(UPLOADS_DIR)

@eel.expose
def login(username, password):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT id, username, nivel FROM usuarios WHERE username = ? AND password = ?", (username, password))
        user = cursor.fetchone()
        conn.close()
        
        if user:
            is_admin = (user[2] == 'admin')
            return {
                'success': True,
                'user': {
                    'id': user[0],
                    'username': user[1],
                    'level': None if is_admin else user[2],
                    'isAdmin': is_admin
                }
            }
        else:
            return {'success': False, 'error': 'Usuario o contraseña incorrectos'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_admin_account():
    """Obtiene los datos de la cuenta administradora para su edición."""
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, username, password, pregunta_1, respuesta_1, pregunta_2, respuesta_2, pregunta_3, respuesta_3, gmail
            FROM usuarios WHERE nivel = 'admin' LIMIT 1
        """)
        row = cursor.fetchone()
        
        # También buscar en configuración
        cursor.execute("SELECT valor FROM configuracion WHERE clave = 'cloud_gmail'")
        cfg_row = cursor.fetchone()
        cfg_gmail = cfg_row[0] if (cfg_row and cfg_row[0]) else ''

        conn.close()
        if row:
            gmail_final = (row[9] if len(row) > 9 and row[9] else '') or cfg_gmail
            return {
                'success': True,
                'data': {
                    'id': row[0],
                    'username': row[1],
                    'password': row[2],
                    'pregunta_1': row[3] or '',
                    'respuesta_1': row[4] or '',
                    'pregunta_2': row[5] or '',
                    'respuesta_2': row[6] or '',
                    'pregunta_3': row[7] or '',
                    'respuesta_3': row[8] or '',
                    'gmail': gmail_final or '',
                }
            }
        return {'success': False, 'error': 'No se encontró la cuenta de administrador'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def update_admin_account(new_username, new_password, p1, r1, p2, r2, p3, r3, gmail=''):
    """Permite al administrador modificar su usuario, contraseña, 3 preguntas de seguridad y correo de la nube."""
    try:
        new_username = new_username.strip()
        new_password = new_password.strip()
        p1, r1 = p1.strip().upper(), r1.strip().upper()
        p2, r2 = p2.strip().upper(), r2.strip().upper()
        p3, r3 = p3.strip().upper(), r3.strip().upper()
        gmail = (gmail or '').strip()

        if not new_username or not new_password:
            return {'success': False, 'error': 'El usuario y la contraseña no pueden estar vacíos'}
        if not p1 or not r1 or not p2 or not r2 or not p3 or not r3:
            return {'success': False, 'error': 'Debes completar las 3 preguntas y 3 respuestas de seguridad'}

        conn = get_conn()
        cursor = conn.cursor()

        # Comprobar si otro usuario ya tiene ese nombre
        cursor.execute("SELECT id FROM usuarios WHERE username = ? AND nivel != 'admin'", (new_username,))
        if cursor.fetchone():
            conn.close()
            return {'success': False, 'error': 'Ese nombre de usuario ya está en uso'}

        cursor.execute("""
            UPDATE usuarios SET
                username = ?,
                password = ?,
                pregunta_1 = ?,
                respuesta_1 = ?,
                pregunta_2 = ?,
                respuesta_2 = ?,
                pregunta_3 = ?,
                respuesta_3 = ?,
                gmail = ?
            WHERE nivel = 'admin'
        """, (new_username, new_password, p1, r1, p2, r2, p3, r3, gmail))

        if gmail:
            cursor.execute("INSERT OR REPLACE INTO configuracion (clave, valor) VALUES ('cloud_gmail', ?)", (gmail,))

        conn.commit()
        conn.close()
        return {'success': True, 'new_username': new_username, 'gmail': gmail}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def register(username, password, nivel, p1='', r1='', p2='', r2='', p3='', r3=''):
    try:
        username = username.strip()
        password = password.strip()
        p1, r1 = p1.strip().upper(), r1.strip().upper()
        p2, r2 = p2.strip().upper(), r2.strip().upper()
        p3, r3 = p3.strip().upper(), r3.strip().upper()

        if not username or not password:
            return {'success': False, 'error': 'Completa usuario y contraseña'}
        if not p1 or not r1 or not p2 or not r2 or not p3 or not r3:
            return {'success': False, 'error': 'Debes configurar las 3 preguntas y respuestas de seguridad'}

        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM usuarios WHERE username = ?", (username,))
        if cursor.fetchone():
            conn.close()
            return {'success': False, 'error': 'El usuario ya existe'}
            
        cursor.execute("""
            INSERT INTO usuarios (username, password, nivel, pregunta_1, respuesta_1, pregunta_2, respuesta_2, pregunta_3, respuesta_3)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (username, password, nivel, p1, r1, p2, r2, p3, r3))
        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_users():
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT id, username, nivel FROM usuarios WHERE nivel != 'admin'")
        rows = cursor.fetchall()
        conn.close()
        return {'success': True, 'users': [{'id': r[0], 'username': r[1], 'nivel': r[2]} for r in rows]}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def delete_user(user_id):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM usuarios WHERE id = ? AND nivel != 'admin'", (user_id,))
        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_teacher_account(teacher_id):
    """Obtiene los datos completos de un profesor para que el admin lo modifique."""
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, username, password, nivel, pregunta_1, respuesta_1, pregunta_2, respuesta_2, pregunta_3, respuesta_3
            FROM usuarios WHERE id = ? AND nivel != 'admin'
        """, (teacher_id,))
        row = cursor.fetchone()
        conn.close()
        if row:
            return {
                'success': True,
                'data': {
                    'id': row[0],
                    'username': row[1],
                    'password': row[2],
                    'nivel': row[3],
                    'pregunta_1': row[4] or '',
                    'respuesta_1': row[5] or '',
                    'pregunta_2': row[6] or '',
                    'respuesta_2': row[7] or '',
                    'pregunta_3': row[8] or '',
                    'respuesta_3': row[9] or '',
                }
            }
        return {'success': False, 'error': 'Profesor no encontrado'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def update_teacher_account(teacher_id, username, new_password, nivel, p1, r1, p2, r2, p3, r3):
    """Permite al administrador modificar un profesor incluyendo usuario, contraseña, nivel y preguntas de seguridad."""
    try:
        username = username.strip()
        new_password = new_password.strip()
        p1, r1 = p1.strip().upper(), r1.strip().upper()
        p2, r2 = p2.strip().upper(), r2.strip().upper()
        p3, r3 = p3.strip().upper(), r3.strip().upper()

        if not username:
            return {'success': False, 'error': 'El nombre de usuario no puede estar vacío'}
        if not p1 or not r1 or not p2 or not r2 or not p3 or not r3:
            return {'success': False, 'error': 'Debes completar las 3 preguntas y 3 respuestas de seguridad'}

        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM usuarios WHERE username = ? AND id != ?", (username, teacher_id))
        if cursor.fetchone():
            conn.close()
            return {'success': False, 'error': 'Ese nombre de usuario ya está en uso por otra cuenta'}

        if new_password:
            cursor.execute("""
                UPDATE usuarios SET
                    username = ?,
                    password = ?,
                    nivel = ?,
                    pregunta_1 = ?,
                    respuesta_1 = ?,
                    pregunta_2 = ?,
                    respuesta_2 = ?,
                    pregunta_3 = ?,
                    respuesta_3 = ?
                WHERE id = ? AND nivel != 'admin'
            """, (username, new_password, nivel, p1, r1, p2, r2, p3, r3, teacher_id))
        else:
            cursor.execute("""
                UPDATE usuarios SET
                    username = ?,
                    nivel = ?,
                    pregunta_1 = ?,
                    respuesta_1 = ?,
                    pregunta_2 = ?,
                    respuesta_2 = ?,
                    pregunta_3 = ?,
                    respuesta_3 = ?
                WHERE id = ? AND nivel != 'admin'
            """, (username, nivel, p1, r1, p2, r2, p3, r3, teacher_id))

        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_security_question(username, exclude_index=None):
    """Devuelve aleatoriamente una de las 3 preguntas de seguridad configuradas para la cuenta."""
    try:
        username = username.strip()
        if not username:
            return {'success': False, 'error': 'Ingresa un nombre de usuario'}

        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT username, pregunta_1, respuesta_1, pregunta_2, respuesta_2, pregunta_3, respuesta_3
            FROM usuarios WHERE username = ?
        """, (username,))
        row = cursor.fetchone()
        conn.close()

        if not row:
            return {'success': False, 'error': 'No se encontró ninguna cuenta con ese usuario'}

        questions = []
        if row[1] and row[2]:
            questions.append((1, row[1]))
        if row[3] and row[4]:
            questions.append((2, row[3]))
        if row[5] and row[6]:
            questions.append((3, row[5]))

        if not questions:
            return {'success': False, 'error': 'Esta cuenta no tiene preguntas de seguridad configuradas'}

        # Si se solicita excluir el índice actual (para 'probar otra pregunta')
        candidates = [q for q in questions if q[0] != exclude_index]
        if not candidates:
            candidates = questions

        chosen = random.choice(candidates)
        return {
            'success': True,
            'username': row[0],
            'question_index': chosen[0],
            'question': chosen[1],
            'total_questions': len(questions)
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def verify_security_answer(username, question_index, answer):
    """Verifica si la respuesta a la pregunta indicada es correcta (comparación en mayúsculas)."""
    try:
        username = username.strip()
        answer = answer.strip().upper()
        if not username or not answer:
            return {'success': False, 'error': 'Debes ingresar tu respuesta'}

        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT username, password, respuesta_1, respuesta_2, respuesta_3
            FROM usuarios WHERE username = ?
        """, (username,))
        row = cursor.fetchone()
        conn.close()

        if not row:
            return {'success': False, 'error': 'Usuario no encontrado'}

        respuestas_map = {1: row[2], 2: row[3], 3: row[4]}
        expected = (respuestas_map.get(int(question_index)) or '').strip().upper()

        if expected and answer == expected:
            return {
                'success': True,
                'username': row[0],
                'password': row[1]
            }
        else:
            return {'success': False, 'error': 'Respuesta incorrecta. Verifica e intenta nuevamente.'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_user_security(user_id):
    """Permite a un usuario consultar sus preguntas de seguridad."""
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, username, pregunta_1, respuesta_1, pregunta_2, respuesta_2, pregunta_3, respuesta_3
            FROM usuarios WHERE id = ?
        """, (user_id,))
        row = cursor.fetchone()
        conn.close()
        if row:
            return {
                'success': True,
                'data': {
                    'id': row[0],
                    'username': row[1],
                    'pregunta_1': row[2] or '',
                    'respuesta_1': row[3] or '',
                    'pregunta_2': row[4] or '',
                    'respuesta_2': row[5] or '',
                    'pregunta_3': row[6] or '',
                    'respuesta_3': row[7] or '',
                }
            }
        return {'success': False, 'error': 'Usuario no encontrado'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def update_user_security(user_id, new_password, p1, r1, p2, r2, p3, r3):
    """Permite a un usuario actualizar su contraseña y sus 3 preguntas y respuestas de seguridad."""
    try:
        p1, r1 = p1.strip().upper(), r1.strip().upper()
        p2, r2 = p2.strip().upper(), r2.strip().upper()
        p3, r3 = p3.strip().upper(), r3.strip().upper()

        if not p1 or not r1 or not p2 or not r2 or not p3 or not r3:
            return {'success': False, 'error': 'Debes completar las 3 preguntas y 3 respuestas de seguridad'}

        conn = get_conn()
        cursor = conn.cursor()
        if new_password and new_password.strip():
            cursor.execute("""
                UPDATE usuarios SET
                    password = ?,
                    pregunta_1 = ?,
                    respuesta_1 = ?,
                    pregunta_2 = ?,
                    respuesta_2 = ?,
                    pregunta_3 = ?,
                    respuesta_3 = ?
                WHERE id = ?
            """, (new_password.strip(), p1, r1, p2, r2, p3, r3, user_id))
        else:
            cursor.execute("""
                UPDATE usuarios SET
                    pregunta_1 = ?,
                    respuesta_1 = ?,
                    pregunta_2 = ?,
                    respuesta_2 = ?,
                    pregunta_3 = ?,
                    respuesta_3 = ?
                WHERE id = ?
            """, (p1, r1, p2, r2, p3, r3, user_id))

        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}
import base64
import shutil

@eel.expose
def get_alumnos(nivel=None):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        if nivel:
            cursor.execute("SELECT a.id, a.cedula, a.nombre, a.apellido, a.nivel, a.estado, GROUP_CONCAT(n.anio), a.tipo, a.ingreso_periodo, a.direccion, a.ciudad, a.estado_residencia, a.telefono_casa FROM alumnos a LEFT JOIN notas n ON a.id = n.alumno_id WHERE a.nivel = ? GROUP BY a.id", (nivel,))
        else:
            cursor.execute("SELECT a.id, a.cedula, a.nombre, a.apellido, a.nivel, a.estado, GROUP_CONCAT(n.anio), a.tipo, a.ingreso_periodo, a.direccion, a.ciudad, a.estado_residencia, a.telefono_casa FROM alumnos a LEFT JOIN notas n ON a.id = n.alumno_id GROUP BY a.id")
        rows = cursor.fetchall()
        conn.close()
        
        result = []
        for r in rows:
            anios_str = r[6]
            anios_list = []
            if anios_str:
                anios_list = list(set([a for a in anios_str.split(',') if a]))
                
            result.append({
                'id': r[0],
                'cedula': r[1],
                'nombre': r[2],
                'apellido': r[3],
                'level': r[4],
                'status': r[5],
                'anios': anios_list,
                'tipo': r[7] if len(r) > 7 and r[7] else 'Regular',
                'ingreso_periodo': r[8] if len(r) > 8 else None,
                'direccion': r[9] if len(r) > 9 else None,
                'ciudad': r[10] if len(r) > 10 else None,
                'estado_residencia': r[11] if len(r) > 11 else None,
                'telefono_casa': r[12] if len(r) > 12 else None,
            })
        return result
    except Exception as e:
        return []

@eel.expose
def add_alumno(cedula, nombre, apellido, nivel, tipo='Regular', ingreso_periodo=None,
               direccion=None, ciudad=None, estado_residencia=None, telefono_casa=None):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO alumnos (cedula, nombre, apellido, nivel, tipo, ingreso_periodo, direccion, ciudad, estado_residencia, telefono_casa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (cedula, nombre, apellido, nivel, tipo, ingreso_periodo, direccion, ciudad, estado_residencia, telefono_casa)
        )
        alumno_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return {'success': True, 'id': alumno_id}
    except sqlite3.IntegrityError:
        return {'success': False, 'error': 'Ya existe un alumno con esa cédula'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def save_familiares(alumno_id, familiares):
    """Reemplaza todos los familiares de un alumno."""
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM familiares WHERE alumno_id = ?", (alumno_id,))
        for f in familiares:
            cursor.execute(
                "INSERT INTO familiares (alumno_id, nombre, apellido, cedula, telefono, parentesco) VALUES (?, ?, ?, ?, ?, ?)",
                (alumno_id, f.get('nombre',''), f.get('apellido',''), f.get('cedula',''), f.get('telefono',''), f.get('parentesco', 'Padre/Madre'))
            )
        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_familiares(alumno_id):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT id, nombre, apellido, cedula, telefono, parentesco FROM familiares WHERE alumno_id = ?", (alumno_id,))
        rows = cursor.fetchall()
        conn.close()
        return {'success': True, 'familiares': [
            {'id': r[0], 'nombre': r[1], 'apellido': r[2], 'cedula': r[3], 'telefono': r[4], 'parentesco': r[5]}
            for r in rows
        ]}
    except Exception as e:
        return {'success': False, 'familiares': []}

@eel.expose
def update_alumno_datos(alumno_id, direccion, ciudad, estado_residencia, telefono_casa):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE alumnos SET direccion=?, ciudad=?, estado_residencia=?, telefono_casa=? WHERE id=?",
            (direccion, ciudad, estado_residencia, telefono_casa, alumno_id)
        )
        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def delete_alumno(id):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        
        # Eliminar archivos físicamente
        cursor.execute("SELECT archivo_ruta FROM notas WHERE alumno_id = ?", (id,))
        for row in cursor.fetchall():
            if os.path.exists(row[0]):
                os.remove(row[0])
                
        cursor.execute("DELETE FROM alumnos WHERE id = ?", (id,))
        cursor.execute("DELETE FROM notas WHERE alumno_id = ?", (id,))
        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def upload_nota(alumno_id, periodo, base64_data, filename, anio):
    try:
        if not os.path.exists(UPLOADS_DIR):
            os.makedirs(UPLOADS_DIR)
            
        if ',' in base64_data:
            base64_data = base64_data.split(',')[1]
            
        rel_path = os.path.join('uploads', f'alumno_{alumno_id}_{periodo.replace(" ", "_")}_{filename}')
        file_path = resolve_data_path(rel_path)
        
        with open(file_path, "wb") as fh:
            fh.write(base64.b64decode(base64_data))
            
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT id, archivo_ruta FROM notas WHERE alumno_id = ? AND periodo = ?", (alumno_id, periodo))
        existing = cursor.fetchone()
        
        if existing:
            old_path = resolve_data_path(existing[1])
            if old_path and os.path.exists(old_path):
                os.remove(old_path)
            cursor.execute("UPDATE notas SET archivo_nombre = ?, archivo_ruta = ?, anio = ? WHERE id = ?", (filename, rel_path, anio, existing[0]))
        else:
            cursor.execute("INSERT INTO notas (alumno_id, periodo, archivo_nombre, archivo_ruta, anio) VALUES (?, ?, ?, ?, ?)", (alumno_id, periodo, filename, rel_path, anio))

        # Si el período termina en " Repitiente", no se dispara lógica de promoción
        is_repitiente = periodo.endswith(' Repitiente')
        if is_repitiente:
            conn.commit()
            conn.close()
            return {'success': True}
            
        # Promotion and cleanup logic for primaria/prescolar and bachillerato
        cursor.execute("SELECT nivel, tipo, ingreso_periodo FROM alumnos WHERE id = ?", (alumno_id,))
        student = cursor.fetchone()
        if student:
            nivel, tipo, ingreso_periodo = student

            def delete_period_note(p_name):
                cursor.execute("SELECT archivo_ruta FROM notas WHERE alumno_id = ? AND periodo = ?", (alumno_id, p_name))
                for n_row in cursor.fetchall():
                    try:
                        abs_p = resolve_data_path(n_row[0])
                        if abs_p and os.path.exists(abs_p):
                            os.remove(abs_p)
                    except Exception:
                        pass
                cursor.execute("DELETE FROM notas WHERE alumno_id = ? AND periodo = ?", (alumno_id, p_name))

            # --- Lógica Primaria / Preescolar ---
            if nivel in ('primaria', 'prescolar') and tipo in ('Regular', 'Nuevo Ingreso') and periodo == ingreso_periodo:
                SEQUENCE_PERIODOS = [
                    '2do Nivel', '3er Nivel',
                    '1er Grado', '2do Grado', '3er Grado', '4to Grado', '5to Grado', '6to Grado'
                ]
                if ingreso_periodo in SEQUENCE_PERIODOS:
                    idx = SEQUENCE_PERIODOS.index(ingreso_periodo)
                    
                    # Eliminar nota repitiente del período actual si existe
                    delete_period_note(ingreso_periodo + ' Repitiente')
                    
                    # Eliminar la nota del período previo
                    if idx > 0:
                        prev_period = SEQUENCE_PERIODOS[idx - 1]
                        delete_period_note(prev_period)
                    
                    # Promover al siguiente período
                    if idx + 1 < len(SEQUENCE_PERIODOS):
                        next_period = SEQUENCE_PERIODOS[idx + 1]
                        next_level = 'primaria' if 'Grado' in next_period else 'prescolar'
                        cursor.execute("UPDATE alumnos SET ingreso_periodo = ?, nivel = ? WHERE id = ?", (next_period, next_level, alumno_id))
                    else:
                        # Culminó 6to Grado: pasa a Egresado
                        cursor.execute("UPDATE alumnos SET tipo = 'Egresado', ingreso_periodo = '6to Grado' WHERE id = ?", (alumno_id,))

            # --- Lógica Bachillerato ---
            elif nivel == 'bachillerato' and tipo in ('Regular', 'Nuevo Ingreso') and periodo == ingreso_periodo:
                SEQUENCE_BACHILLERATO = ['1er Año', '2do Año', '3er Año', '4to Año', '5to Año']
                if ingreso_periodo in SEQUENCE_BACHILLERATO:
                    b_idx = SEQUENCE_BACHILLERATO.index(ingreso_periodo)

                    # Eliminar nota repitiente del período actual si existe
                    delete_period_note(ingreso_periodo + ' Repitiente')

                    if b_idx == 0:
                        # 1er Año agregado: se elimina 6to Grado si venía de primaria
                        delete_period_note('6to Grado')
                        # Avanza a 2do Año
                        cursor.execute("UPDATE alumnos SET ingreso_periodo = '2do Año' WHERE id = ?", (alumno_id,))

                    elif b_idx == 1:
                        # 2do Año agregado: se conserva 1er Año
                        # Avanza a 3er Año
                        cursor.execute("UPDATE alumnos SET ingreso_periodo = '3er Año' WHERE id = ?", (alumno_id,))

                    elif b_idx == 2:
                        # 3er Año agregado: se elimina 1er Año y se conserva 2do Año
                        delete_period_note('1er Año')
                        # Avanza a 4to Año
                        cursor.execute("UPDATE alumnos SET ingreso_periodo = '4to Año' WHERE id = ?", (alumno_id,))

                    elif b_idx == 3:
                        # 4to Año agregado: se elimina 2do Año y se conserva 3er Año
                        delete_period_note('2do Año')
                        # Avanza a 5to Año
                        cursor.execute("UPDATE alumnos SET ingreso_periodo = '5to Año' WHERE id = ?", (alumno_id,))

                    elif b_idx == 4:
                        # 5to Año agregado:
                        # Se eliminan las notas anteriores y repitientes
                        delete_period_note('1er Año')
                        delete_period_note('2do Año')
                        delete_period_note('3er Año')
                        delete_period_note('4to Año')
                        delete_period_note('Nota Final')
                        delete_period_note('Notas Totales')
                        delete_period_note('1er Año Repitiente')
                        delete_period_note('2do Año Repitiente')
                        delete_period_note('3er Año Repitiente')
                        delete_period_note('4to Año Repitiente')
                        delete_period_note('5to Año Repitiente')

                        # Esta nota pasa a ser 'Nota Final'
                        cursor.execute("UPDATE notas SET periodo = 'Nota Final' WHERE alumno_id = ? AND periodo = '5to Año'", (alumno_id,))

                        # El estudiante pasa a ser Egresado (Graduado)
                        cursor.execute("UPDATE alumnos SET tipo = 'Egresado', ingreso_periodo = '5to Año' WHERE id = ?", (alumno_id,))

            # --- Lógica Egresado de Primaria pasando a 1er Año de Bachillerato ---
            elif nivel in ('primaria', 'prescolar') and tipo == 'Egresado' and periodo == '1er Año':
                delete_period_note('1er Año Repitiente')
                delete_period_note('6to Grado')
                cursor.execute(
                    "UPDATE alumnos SET nivel = 'bachillerato', tipo = 'Regular', ingreso_periodo = '2do Año' WHERE id = ?",
                    (alumno_id,)
                )
                        
        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_notas(alumno_id):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT periodo, archivo_nombre, anio FROM notas WHERE alumno_id = ?", (alumno_id,))
        rows = cursor.fetchall()
        conn.close()
        return {'success': True, 'notas': {r[0]: {'archivo': r[1], 'anio': r[2]} for r in rows}}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def delete_nota(alumno_id, periodo):
    """Elimina una nota específica (archivo + registro en BD)."""
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT archivo_ruta FROM notas WHERE alumno_id = ? AND periodo = ?", (alumno_id, periodo))
        row = cursor.fetchone()
        if row:
            try:
                if os.path.exists(row[0]):
                    os.remove(row[0])
            except Exception:
                pass
            cursor.execute("DELETE FROM notas WHERE alumno_id = ? AND periodo = ?", (alumno_id, periodo))
            conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def open_nota_file(alumno_id, periodo):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        cursor.execute("SELECT archivo_ruta FROM notas WHERE alumno_id = ? AND periodo = ?", (alumno_id, periodo))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return {'success': False, 'error': 'Archivo no encontrado'}
        file_path = resolve_data_path(row[0])
        if not file_path or not os.path.exists(file_path):
            return {'success': False, 'error': 'El archivo ya no existe en el disco'}
        import subprocess, sys
        if sys.platform.startswith('win'):
            os.startfile(file_path)
        elif sys.platform.startswith('darwin'):
            subprocess.Popen(['open', file_path])
        else:
            subprocess.Popen(['xdg-open', file_path])
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def update_anios(alumno_id, periodos_anios):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        for periodo, anio in periodos_anios.items():
            cursor.execute("UPDATE notas SET anio = ? WHERE alumno_id = ? AND periodo = ?", (anio, alumno_id, periodo))
        conn.commit()
        conn.close()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_egresado_years(nivel=None):
    try:
        conn = get_conn()
        cursor = conn.cursor()
        if nivel in ('primaria_prescolar', 'primaria', 'prescolar'):
            cursor.execute("""
                SELECT DISTINCT n.anio FROM notas n 
                JOIN alumnos a ON a.id = n.alumno_id 
                WHERE a.nivel IN ('primaria', 'prescolar', 'primaria_prescolar') 
                AND (a.tipo = 'Egresado' OR a.ingreso_periodo = '6to Grado')
                AND n.anio IS NOT NULL AND n.anio != ''
                ORDER BY n.anio DESC
            """)
        elif nivel == 'bachillerato':
            cursor.execute("""
                SELECT DISTINCT n.anio FROM notas n 
                JOIN alumnos a ON a.id = n.alumno_id 
                WHERE a.nivel = 'bachillerato' 
                AND (a.tipo = 'Egresado' OR a.ingreso_periodo = '5to Año')
                AND n.anio IS NOT NULL AND n.anio != ''
                ORDER BY n.anio DESC
            """)
        else:
            cursor.execute("""
                SELECT DISTINCT n.anio FROM notas n 
                JOIN alumnos a ON a.id = n.alumno_id 
                WHERE (a.tipo = 'Egresado' OR a.ingreso_periodo IN ('6to Grado', '5to Año'))
                AND n.anio IS NOT NULL AND n.anio != ''
                ORDER BY n.anio DESC
            """)
        rows = cursor.fetchall()
        conn.close()
        years = [r[0] for r in rows if r[0]]
        return {'success': True, 'years': years}
    except Exception as e:
        return {'success': False, 'error': str(e), 'years': []}

@eel.expose
def export_students(nivel, selected_year=None, export_all=False, export_mode='all', egresado_year=None):
    try:
        conn = get_conn()
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        
        # Determinación de la consulta según export_mode
        if export_mode == 'egresados' or selected_year == 'Egresados':
            target_egresado_year = egresado_year if (egresado_year and egresado_year != 'all') else None
            
            if nivel in ('primaria_prescolar', 'primaria', 'prescolar'):
                level_filter = "a.nivel IN ('primaria', 'prescolar', 'primaria_prescolar') AND (a.tipo = 'Egresado' OR a.ingreso_periodo = '6to Grado')"
                nivel_tag = "Egresados_Primaria"
            elif nivel == 'bachillerato':
                level_filter = "a.nivel = 'bachillerato' AND (a.tipo = 'Egresado' OR a.ingreso_periodo = '5to Año')"
                nivel_tag = "Egresados_Bachillerato"
            else:
                level_filter = "(a.tipo = 'Egresado' OR a.ingreso_periodo IN ('6to Grado', '5to Año'))"
                nivel_tag = "Egresados"

            if target_egresado_year:
                cursor.execute(f"""
                    SELECT DISTINCT a.* FROM alumnos a 
                    INNER JOIN notas n ON a.id = n.alumno_id 
                    WHERE {level_filter}
                    AND n.anio = ?
                """, (target_egresado_year,))
            else:
                cursor.execute(f"SELECT DISTINCT a.* FROM alumnos a WHERE {level_filter}")
        elif export_mode == 'year' and selected_year:
            nivel_tag = selected_year.replace(' ', '_')
            if nivel in ('primaria_prescolar', 'primaria', 'prescolar'):
                cursor.execute("""
                    SELECT DISTINCT a.* FROM alumnos a 
                    LEFT JOIN notas n ON a.id = n.alumno_id 
                    WHERE a.nivel IN ('primaria', 'prescolar', 'primaria_prescolar') 
                    AND (a.ingreso_periodo = ? OR n.periodo = ?)
                    AND (a.tipo IS NULL OR a.tipo != 'Egresado')
                """, (selected_year, selected_year))
            elif nivel == 'bachillerato':
                cursor.execute("""
                    SELECT DISTINCT a.* FROM alumnos a 
                    LEFT JOIN notas n ON a.id = n.alumno_id 
                    WHERE a.nivel = 'bachillerato' 
                    AND (a.ingreso_periodo = ? OR n.periodo = ?)
                    AND (a.tipo IS NULL OR a.tipo != 'Egresado')
                """, (selected_year, selected_year))
            else:
                cursor.execute("""
                    SELECT DISTINCT a.* FROM alumnos a 
                    LEFT JOIN notas n ON a.id = n.alumno_id 
                    WHERE (a.ingreso_periodo = ? OR n.periodo = ?)
                    AND (a.tipo IS NULL OR a.tipo != 'Egresado')
                """, (selected_year, selected_year))
        else: # export_all or export_mode == 'all'
            nivel_tag = "Todos"
            if nivel in ('primaria_prescolar', 'primaria', 'prescolar'):
                cursor.execute("SELECT * FROM alumnos WHERE nivel IN ('primaria', 'prescolar', 'primaria_prescolar') AND (tipo IS NULL OR tipo != 'Egresado')")
            elif nivel == 'bachillerato':
                cursor.execute("SELECT * FROM alumnos WHERE nivel = 'bachillerato' AND (tipo IS NULL OR tipo != 'Egresado')")
            else: # admin u otro
                cursor.execute("SELECT * FROM alumnos WHERE tipo IS NULL OR tipo != 'Egresado'")
                
        alumnos = cursor.fetchall()
        
        if not alumnos:
            conn.close()
            det_err = f" (Año de egreso: {egresado_year})" if (export_mode == 'egresados' and egresado_year) else (f" de {selected_year}" if selected_year else "")
            return {'success': False, 'error': f'No hay estudiantes para exportar{det_err}.'}
            
        alumnos_list = [dict(r) for r in alumnos]
        
        for alumno in alumnos_list:
            cursor.execute("SELECT * FROM familiares WHERE alumno_id = ?", (alumno['id'],))
            alumno['familiares'] = [dict(f) for f in cursor.fetchall()]
            cursor.execute("SELECT * FROM notas WHERE alumno_id = ?", (alumno['id'],))
            alumno['notas'] = [dict(n) for n in cursor.fetchall()]
            
        df = pd.DataFrame(alumnos_list)
        excel_buffer = io.BytesIO()
        df.drop(columns=['familiares', 'notas'], errors='ignore').to_excel(excel_buffer, index=False)
        excel_data = excel_buffer.getvalue()
        
        # Directorio de exportaciones
        export_dir = EXPORTACIONES_DIR
        if not os.path.exists(export_dir):
            os.makedirs(export_dir)
        
        from datetime import datetime
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        year_suffix = f"_{egresado_year}" if (export_mode == 'egresados' and egresado_year and egresado_year != 'all') else ""
        zip_filename = f'exportacion_{nivel}_{nivel_tag}{year_suffix}_{timestamp}.zip'
        zip_path = os.path.join(export_dir, zip_filename)
        
        base_dir = DATA_DIR
        
        with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
            zf.writestr('estudiantes.xlsx', excel_data)
            
            for alumno in alumnos_list:
                for nota in alumno['notas']:
                    ruta_rel = nota.get('archivo_ruta', '')
                    ruta_abs = os.path.join(base_dir, ruta_rel) if ruta_rel else ''
                    if not os.path.exists(ruta_abs):
                        ruta_abs = ruta_rel
                    if ruta_abs and os.path.exists(ruta_abs):
                        arcname = f"archivos/{os.path.basename(ruta_abs)}"
                        zf.write(ruta_abs, arcname)
                        nota['archivo_zip_path'] = arcname

            # Escribir data.json una sola vez con la info completa
            zf.writestr('data.json', json.dumps(alumnos_list, ensure_ascii=False))

        conn.close()
        
        import subprocess
        subprocess.Popen(f'explorer /select,"{zip_path}"')
        
        return {
            'success': True, 
            'filename': zip_filename, 
            'path': zip_path, 
            'count': len(alumnos_list)
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def import_students(base64_zip, target_level, is_new_entry, selected_year=None):
    try:
        if ',' in base64_zip:
            base64_zip = base64_zip.split(',')[1]
            
        zip_data = base64.b64decode(base64_zip)
        zip_buffer = io.BytesIO(zip_data)
        
        base_dir = DATA_DIR
        uploads_dir = UPLOADS_DIR
        if not os.path.exists(uploads_dir):
            os.makedirs(uploads_dir)

        with zipfile.ZipFile(zip_buffer, 'r') as zf:
            if 'data.json' not in zf.namelist():
                return {'success': False, 'error': 'El archivo ZIP no tiene el formato correcto (falta data.json)'}
                
            data = json.loads(zf.read('data.json').decode('utf-8'))
            
            # Extraer archivos de notas a la carpeta uploads
            for name in zf.namelist():
                if (name.startswith('archivos/') or name.startswith('uploads/')) and not name.endswith('/'):
                    fname = os.path.basename(name)
                    if fname:
                        target_file = os.path.join(uploads_dir, fname)
                        with zf.open(name) as src, open(target_file, 'wb') as dst:
                            shutil.copyfileobj(src, dst)
                    
        conn = get_conn()
        cursor = conn.cursor()
        
        # Si se especifica un año en particular, intentar filtrar o asignar dicho año
        if selected_year and selected_year not in ('all', 'todos', 'None', ''):
            matching_data = [a for a in data if a.get('ingreso_periodo') == selected_year]
            if matching_data:
                data = matching_data
            else:
                for a in data:
                    a['ingreso_periodo'] = selected_year
        
        count = 0
        for alumno in data:
            cursor.execute("SELECT id FROM alumnos WHERE cedula = ?", (alumno['cedula'],))
            existing = cursor.fetchone()
            
            if target_level == 'bachillerato':
                nuevo_nivel = 'bachillerato'
                if is_new_entry:
                    tipo = 'Nuevo Ingreso'
                    ingreso_periodo = selected_year if selected_year and selected_year not in ('all', 'todos') else '1er Año'
                else:
                    tipo = alumno.get('tipo', 'Regular')
                    ingreso_periodo = selected_year if (selected_year and selected_year not in ('all', 'todos')) else alumno.get('ingreso_periodo', '1er Año')
            else:
                rec_lvl = alumno.get('nivel', 'primaria')
                nuevo_nivel = rec_lvl if rec_lvl in ('primaria', 'prescolar', 'primaria_prescolar') else 'primaria'
                tipo = alumno.get('tipo', 'Regular')
                ingreso_periodo = selected_year if (selected_year and selected_year not in ('all', 'todos')) else alumno.get('ingreso_periodo')
                
            if existing:
                new_id = existing[0]
                cursor.execute(
                    "UPDATE alumnos SET nombre=?, apellido=?, nivel=?, tipo=?, ingreso_periodo=?, direccion=?, ciudad=?, estado_residencia=?, telefono_casa=? WHERE id=?",
                    (alumno['nombre'], alumno['apellido'], nuevo_nivel, tipo, ingreso_periodo, alumno.get('direccion'), alumno.get('ciudad'), alumno.get('estado_residencia'), alumno.get('telefono_casa'), new_id)
                )
            else:
                cursor.execute(
                    "INSERT INTO alumnos (cedula, nombre, apellido, nivel, tipo, ingreso_periodo, direccion, ciudad, estado_residencia, telefono_casa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (alumno['cedula'], alumno['nombre'], alumno['apellido'], nuevo_nivel, tipo, ingreso_periodo, alumno.get('direccion'), alumno.get('ciudad'), alumno.get('estado_residencia'), alumno.get('telefono_casa'))
                )
                new_id = cursor.lastrowid
            
            for fam in alumno.get('familiares', []):
                cursor.execute("SELECT id FROM familiares WHERE alumno_id = ? AND nombre = ? AND apellido = ?", (new_id, fam['nombre'], fam['apellido']))
                if not cursor.fetchone():
                    cursor.execute(
                        "INSERT INTO familiares (alumno_id, nombre, apellido, cedula, telefono, parentesco) VALUES (?, ?, ?, ?, ?, ?)",
                        (new_id, fam['nombre'], fam['apellido'], fam.get('cedula'), fam.get('telefono'), fam.get('parentesco', 'Padre/Madre'))
                    )
                
            for nota in alumno.get('notas', []):
                fname = ''
                if 'archivo_zip_path' in nota:
                    fname = os.path.basename(nota['archivo_zip_path'])
                if not fname and nota.get('archivo_ruta'):
                    fname = os.path.basename(nota['archivo_ruta'])
                    
                new_ruta = os.path.join('uploads', fname) if fname else nota.get('archivo_ruta', '')
                
                cursor.execute("SELECT id FROM notas WHERE alumno_id = ? AND periodo = ?", (new_id, nota['periodo']))
                n_exist = cursor.fetchone()
                if n_exist:
                    cursor.execute(
                        "UPDATE notas SET archivo_nombre = ?, archivo_ruta = ?, anio = ? WHERE id = ?",
                        (nota['archivo_nombre'], new_ruta, nota.get('anio'), n_exist[0])
                    )
                else:
                    cursor.execute(
                        "INSERT INTO notas (alumno_id, periodo, archivo_nombre, archivo_ruta, anio) VALUES (?, ?, ?, ?, ?)",
                        (new_id, nota['periodo'], nota['archivo_nombre'], new_ruta, nota.get('anio'))
                    )
            count += 1
            
        conn.commit()
        conn.close()
        
        return {'success': True, 'imported_count': count}
    except Exception as e:
        return {'success': False, 'error': str(e)}

# ==================== CLOUD BACKUP & RESTORE (CLOUDFLARE R2) ====================

R2_ENDPOINT = 'https://5bd77c23875e3e0efea4af92be993065.r2.cloudflarestorage.com'
R2_ACCESS_KEY = '3e7a20e9f2f25593711536744282427d'
R2_SECRET_KEY = '238fdc516b7dd7954961337678e24a2576e1829d591787d6d29cdc6aa56c6ac5'
R2_BUCKET = 'respaldos-colegio'

_R2_CLOCK_OFFSET_SEC = None
_ORIG_BOTOCORE_GET_DT = None

def _sync_r2_clock_if_needed():
    """Sincroniza la hora usada por botocore con el servidor de Cloudflare R2 si el reloj de Windows está desfasado."""
    global _R2_CLOCK_OFFSET_SEC, _ORIG_BOTOCORE_GET_DT
    if _R2_CLOCK_OFFSET_SEC is not None:
        return
    try:
        import urllib.request
        import urllib.error
        import email.utils
        import datetime
        import botocore.auth

        req = urllib.request.Request(R2_ENDPOINT, method='HEAD')
        try:
            resp = urllib.request.urlopen(req, timeout=4)
            date_hdr = resp.headers.get('Date')
        except urllib.error.HTTPError as e:
            date_hdr = e.headers.get('Date')

        if not date_hdr:
            _R2_CLOCK_OFFSET_SEC = 0.0
            return

        srv_dt = email.utils.parsedate_to_datetime(date_hdr)
        offset = (srv_dt - datetime.datetime.now(datetime.timezone.utc)).total_seconds()
        _R2_CLOCK_OFFSET_SEC = offset

        if abs(offset) > 60:
            if _ORIG_BOTOCORE_GET_DT is None:
                _ORIG_BOTOCORE_GET_DT = botocore.auth.get_current_datetime
            orig_fn = _ORIG_BOTOCORE_GET_DT
            botocore.auth.get_current_datetime = lambda: orig_fn() + datetime.timedelta(seconds=_R2_CLOCK_OFFSET_SEC)
    except Exception:
        # Si falla la consulta de hora (ej. sin internet), no bloquear y dejar que boto3 maneje el error normal
        pass

def get_r2_client():
    """Retorna un cliente boto3 configurado para Cloudflare R2."""
    import boto3
    from botocore.config import Config
    _sync_r2_clock_if_needed()
    return boto3.client(
        's3',
        endpoint_url=R2_ENDPOINT,
        aws_access_key_id=R2_ACCESS_KEY,
        aws_secret_access_key=R2_SECRET_KEY,
        config=Config(signature_version='s3v4'),
        region_name='auto'
    )

def get_local_backups_dir():
    """Directorio local de respaldos dentro de los datos de la app."""
    b_dir = RESPALDOS_DIR
    if not os.path.exists(b_dir):
        os.makedirs(b_dir, exist_ok=True)
    return b_dir

@eel.expose
def get_cloud_config(user_id=None):
    """Devuelve el estado de conexión con Cloudflare R2."""
    try:
        is_admin = False
        if user_id:
            conn = get_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT nivel FROM usuarios WHERE id = ?", (user_id,))
            u_row = cursor.fetchone()
            if u_row and u_row[0] == 'admin':
                is_admin = True
            conn.close()

        return {
            'success': True,
            'is_admin': is_admin,
            'cloud_provider': 'Cloudflare R2',
            'bucket': R2_BUCKET,
            'status': 'online'
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_available_periods_for_backup(nivel=None):
    """Devuelve la lista completa de años/grados y egresados disponibles para filtrar al hacer backup."""
    try:
        nivel_norm = (nivel or '').strip().lower()

        primaria_periods = [
            '2do Nivel', '3er Nivel',
            '1er Grado', '2do Grado', '3er Grado', '4to Grado', '5to Grado', '6to Grado',
            'Egresados'
        ]
        bachillerato_periods = [
            '1er Año', '2do Año', '3er Año', '4to Año', '5to Año',
            'Egresados'
        ]

        if nivel_norm == 'bachillerato':
            periods = bachillerato_periods
        elif nivel_norm in ('primaria', 'prescolar', 'primaria_prescolar'):
            periods = primaria_periods
        else:
            periods = (
                [{'nivel': 'Preescolar / Primaria', 'periodo': p} for p in primaria_periods[:-1]] +
                [{'nivel': 'Primaria', 'periodo': 'Egresados (Primaria)'}] +
                [{'nivel': 'Bachillerato', 'periodo': p} for p in bachillerato_periods[:-1]] +
                [{'nivel': 'Bachillerato', 'periodo': 'Egresados (Bachillerato)'}] +
                [{'nivel': 'Todos', 'periodo': 'Egresados'}]
            )

        return {'success': True, 'periods': periods, 'nivel': nivel_norm}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_cloud_storage_info():
    """Calcula y devuelve el espacio ocupado y disponible en Cloudflare R2."""
    try:
        s3 = get_r2_client()
        res = s3.list_objects_v2(Bucket=R2_BUCKET)
        contents = res.get('Contents', [])
        total_bytes = sum(item['Size'] for item in contents)
        limit_bytes = 10 * 1024 * 1024 * 1024  # 10 GB límite gratuito de Cloudflare R2

        used_mb = total_bytes / (1024 * 1024)
        if used_mb >= 1024:
            used_str = f"{used_mb / 1024:.2f} GB"
        elif used_mb >= 1:
            used_str = f"{used_mb:.2f} MB"
        else:
            used_str = f"{total_bytes / 1024:.1f} KB" if total_bytes > 0 else "0 KB"

        free_bytes = max(0, limit_bytes - total_bytes)
        free_gb = free_bytes / (1024 * 1024 * 1024)
        free_str = f"{free_gb:.2f} GB"

        percentage = min(100.0, (total_bytes / limit_bytes) * 100) if limit_bytes > 0 else 0.0

        return {
            'success': True,
            'used_bytes': total_bytes,
            'used_str': used_str,
            'total_bytes': limit_bytes,
            'total_str': "10 GB",
            'free_bytes': free_bytes,
            'free_str': free_str,
            'percentage': round(percentage, 2),
            'files_count': len(contents),
            'bucket': R2_BUCKET
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def backup_to_cloud(user_id=None, nivel=None, gmail=None, ingreso_periodo_filter=None):
    """Genera el respaldo de alumnos y lo sube a Cloudflare R2.
    Permite filtrar por nivel (bachillerato/primaria/todos) Y por año/grado específico (ingreso_periodo).
    """
    try:
        conn = get_conn()
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()

        is_admin = False
        if user_id:
            cursor.execute("SELECT nivel FROM usuarios WHERE id = ?", (user_id,))
            u_row = cursor.fetchone()
            if u_row and u_row['nivel'] == 'admin':
                is_admin = True

        # Filtro combinado: nivel + año/grado específico
        nivel_norm = (nivel or '').strip().lower()
        periodo_filter = (ingreso_periodo_filter or '').strip()

        if periodo_filter and periodo_filter not in ('', 'todos', 'general'):
            # Caso especial: Egresados
            if periodo_filter == 'Egresados (Primaria)':
                cursor.execute(
                    "SELECT * FROM alumnos WHERE nivel IN ('primaria', 'prescolar', 'primaria_prescolar') AND tipo = 'Egresado'"
                )
                nivel_tag = "Primaria_Egresados"
            elif periodo_filter == 'Egresados (Bachillerato)':
                cursor.execute(
                    "SELECT * FROM alumnos WHERE nivel = 'bachillerato' AND tipo = 'Egresado'"
                )
                nivel_tag = "Bachillerato_Egresados"
            elif periodo_filter == 'Egresados':
                if nivel_norm == 'bachillerato':
                    cursor.execute("SELECT * FROM alumnos WHERE nivel = 'bachillerato' AND tipo = 'Egresado'")
                    nivel_tag = "Bachillerato_Egresados"
                elif nivel_norm in ('primaria_prescolar', 'primaria', 'prescolar'):
                    cursor.execute("SELECT * FROM alumnos WHERE nivel IN ('primaria', 'prescolar', 'primaria_prescolar') AND tipo = 'Egresado'")
                    nivel_tag = "Primaria_Egresados"
                else:
                    cursor.execute("SELECT * FROM alumnos WHERE tipo = 'Egresado'")
                    nivel_tag = "Egresados"
            else:
                # Filtrar por año/grado específico (solo estudiantes activos/no egresados de ese grado)
                if nivel_norm == 'bachillerato':
                    cursor.execute(
                        "SELECT * FROM alumnos WHERE nivel = 'bachillerato' AND ingreso_periodo = ? AND (tipo IS NULL OR tipo != 'Egresado')",
                        (periodo_filter,)
                    )
                elif nivel_norm in ('primaria_prescolar', 'primaria', 'prescolar'):
                    cursor.execute(
                        "SELECT * FROM alumnos WHERE nivel IN ('primaria', 'prescolar', 'primaria_prescolar') AND ingreso_periodo = ? AND (tipo IS NULL OR tipo != 'Egresado')",
                        (periodo_filter,)
                    )
                else:
                    cursor.execute(
                        "SELECT * FROM alumnos WHERE ingreso_periodo = ? AND (tipo IS NULL OR tipo != 'Egresado')",
                        (periodo_filter,)
                    )
                # Generar tag limpio para el nombre del archivo
                tag_periodo = periodo_filter.replace(' ', '_').replace('/', '-')
                if nivel_norm == 'bachillerato':
                    nivel_tag = f"Bachillerato_{tag_periodo}"
                elif nivel_norm in ('primaria_prescolar', 'primaria', 'prescolar'):
                    nivel_tag = f"Primaria_{tag_periodo}"
                else:
                    nivel_tag = tag_periodo
        elif nivel_norm == 'bachillerato':
            cursor.execute("SELECT * FROM alumnos WHERE nivel = 'bachillerato'")
            nivel_tag = "Bachillerato"
        elif nivel_norm in ('primaria_prescolar', 'primaria', 'prescolar'):
            cursor.execute("SELECT * FROM alumnos WHERE nivel IN ('primaria', 'prescolar', 'primaria_prescolar')")
            nivel_tag = "Primaria_Preescolar"
        else:
            cursor.execute("SELECT * FROM alumnos")
            nivel_tag = "Todos"

        rows = cursor.fetchall()
        if not rows:
            conn.close()
            return {'success': False, 'error': f'No hay alumnos registrados en el nivel {nivel_tag} para respaldar.'}

        alumnos_list = [dict(r) for r in rows]
        for a in alumnos_list:
            cursor.execute("SELECT * FROM familiares WHERE alumno_id = ?", (a['id'],))
            a['familiares'] = [dict(f) for f in cursor.fetchall()]
            cursor.execute("SELECT * FROM notas WHERE alumno_id = ?", (a['id'],))
            a['notas'] = [dict(n) for n in cursor.fetchall()]

        conn.close()

        # Generar Excel
        df = pd.DataFrame(alumnos_list)
        excel_buffer = io.BytesIO()
        df.drop(columns=['familiares', 'notas'], errors='ignore').to_excel(excel_buffer, index=False)
        excel_data = excel_buffer.getvalue()

        from datetime import datetime
        now = datetime.now()
        timestamp = now.strftime('%Y%m%d_%H%M%S')
        fecha_legible = now.strftime('%d/%m/%Y %I:%M %p')
        zip_filename = f'Respaldo_{nivel_tag}_{timestamp}.zip'

        local_dir = get_local_backups_dir()
        zip_path = os.path.join(local_dir, zip_filename)
        base_dir = DATA_DIR

        metadata = {
            'tipo': 'backup_sistema_ce',
            'nivel': nivel,
            'nivel_tag': nivel_tag,
            'fecha': fecha_legible,
            'timestamp': timestamp,
            'total_alumnos': len(alumnos_list),
            'cloud': 'Cloudflare R2'
        }

        with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
            zf.writestr('metadata.json', json.dumps(metadata, ensure_ascii=False, indent=2))
            zf.writestr('data.json', json.dumps(alumnos_list, ensure_ascii=False))
            zf.writestr('estudiantes.xlsx', excel_data)

            # Empaquetar archivos físicos de notas
            for a in alumnos_list:
                for nota in a['notas']:
                    ruta_rel = nota.get('archivo_ruta', '')
                    ruta_abs = os.path.join(base_dir, ruta_rel) if ruta_rel else ''
                    if not os.path.exists(ruta_abs):
                        ruta_abs = ruta_rel
                    if ruta_abs and os.path.exists(ruta_abs):
                        arcname = f"archivos/{os.path.basename(ruta_abs)}"
                        zf.write(ruta_abs, arcname)
                        nota['archivo_zip_path'] = arcname

        file_size_bytes = os.path.getsize(zip_path)
        size_str = f"{file_size_bytes / (1024*1024):.2f} MB" if file_size_bytes >= 1024*1024 else f"{file_size_bytes / 1024:.1f} KB"

        # Subir directamente a Cloudflare R2
        try:
            s3 = get_r2_client()
            s3.upload_file(zip_path, R2_BUCKET, zip_filename)
        except Exception as e_up:
            return {'success': False, 'error': f'Error al subir a Cloudflare R2: {str(e_up)}'}

        return {
            'success': True,
            'filename': zip_filename,
            'path': zip_path,
            'count': len(alumnos_list),
            'fecha': fecha_legible,
            'size': size_str,
            'cloud': 'Cloudflare R2'
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_cloud_backups(target_nivel=None):
    """Lista los respaldos disponibles en Cloudflare R2 y en la carpeta local."""
    try:
        from datetime import datetime
        backups_dict = {}

        # 1. Consultar archivos en Cloudflare R2
        try:
            s3 = get_r2_client()
            res = s3.list_objects_v2(Bucket=R2_BUCKET)
            for item in res.get('Contents', []):
                fname = item['Key']
                if fname.lower().endswith('.zip') and (fname.startswith('Respaldo_') or fname.startswith('exportacion_')):
                    size_bytes = item['Size']
                    size_str = f"{size_bytes / (1024*1024):.2f} MB" if size_bytes >= 1024*1024 else f"{size_bytes / 1024:.1f} KB"
                    mtime = item['LastModified'].timestamp()
                    fecha_str = item['LastModified'].strftime('%d/%m/%Y %I:%M %p')

                    nivel_bk = 'Todos'
                    if 'Bachillerato' in fname or 'bachillerato' in fname:
                        nivel_bk = 'Bachillerato'
                    elif 'Primaria' in fname or 'primaria' in fname:
                        nivel_bk = 'Primaria_Preescolar'

                    backups_dict[fname] = {
                        'filename': fname,
                        'size': size_str,
                        'mtime': mtime,
                        'fecha': fecha_str,
                        'nivel': nivel_bk,
                        'count': 0,
                        'source': 'Cloudflare R2'
                    }
        except Exception as e_s3:
            print('Aviso consultando R2:', e_s3)

        # 2. Complementar con datos locales
        local_dir = get_local_backups_dir()
        if os.path.exists(local_dir):
            for fname in os.listdir(local_dir):
                if fname.lower().endswith('.zip') and (fname.startswith('Respaldo_') or fname.startswith('exportacion_')):
                    fpath = os.path.join(local_dir, fname)
                    if not os.path.isfile(fpath):
                        continue
                    mtime = os.path.getmtime(fpath)
                    size_bytes = os.path.getsize(fpath)
                    size_str = f"{size_bytes / (1024*1024):.2f} MB" if size_bytes >= 1024*1024 else f"{size_bytes / 1024:.1f} KB"
                    fecha_str = datetime.fromtimestamp(mtime).strftime('%d/%m/%Y %I:%M %p')
                    
                    count = 0
                    nivel_bk = 'Todos'
                    if 'Bachillerato' in fname or 'bachillerato' in fname:
                        nivel_bk = 'Bachillerato'
                    elif 'Primaria' in fname or 'primaria' in fname:
                        nivel_bk = 'Primaria_Preescolar'

                    try:
                        with zipfile.ZipFile(fpath, 'r') as zf:
                            if 'metadata.json' in zf.namelist():
                                meta = json.loads(zf.read('metadata.json').decode('utf-8'))
                                count = meta.get('total_alumnos', 0)
                                nivel_bk = meta.get('nivel_tag', meta.get('nivel', nivel_bk))
                                fecha_str = meta.get('fecha', fecha_str)
                            elif 'data.json' in zf.namelist():
                                data_raw = json.loads(zf.read('data.json').decode('utf-8'))
                                count = len(data_raw)
                    except Exception:
                        pass

                    if fname in backups_dict:
                        backups_dict[fname]['count'] = count
                        backups_dict[fname]['nivel'] = nivel_bk
                    else:
                        backups_dict[fname] = {
                            'filename': fname,
                            'size': size_str,
                            'mtime': mtime,
                            'fecha': fecha_str,
                            'nivel': nivel_bk,
                            'count': count,
                            'source': 'Local'
                        }

        backups = list(backups_dict.values())
        backups.sort(key=lambda x: x['mtime'], reverse=True)
        return {'success': True, 'backups': backups, 'cloud_provider': 'Cloudflare R2'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def restore_from_cloud(filename, target_nivel=None):
    """Descarga de Cloudflare R2 si no existe localmente y restaura en SQLite y uploads/."""
    try:
        local_dir = get_local_backups_dir()
        zip_path = os.path.join(local_dir, filename)

        # Si no está local, descargar de Cloudflare R2
        if not os.path.exists(zip_path):
            try:
                s3 = get_r2_client()
                s3.download_file(R2_BUCKET, filename, zip_path)
            except Exception as e_dl:
                return {'success': False, 'error': f'Error descargando de Cloudflare R2: {str(e_dl)}'}

        if not os.path.exists(zip_path):
            return {'success': False, 'error': 'El archivo de respaldo no se pudo encontrar ni descargar.'}

        base_dir = DATA_DIR
        uploads_dir = UPLOADS_DIR
        if not os.path.exists(uploads_dir):
            os.makedirs(uploads_dir)

        with zipfile.ZipFile(zip_path, 'r') as zf:
            if 'data.json' not in zf.namelist():
                return {'success': False, 'error': 'El archivo ZIP no contiene data.json'}

            data = json.loads(zf.read('data.json').decode('utf-8'))

            # Extraer archivos de notas hacia uploads/
            for name in zf.namelist():
                if (name.startswith('archivos/') or name.startswith('uploads/')) and not name.endswith('/'):
                    fname = os.path.basename(name)
                    if fname:
                        dst = os.path.join(uploads_dir, fname)
                        with zf.open(name) as src, open(dst, 'wb') as out_f:
                            shutil.copyfileobj(src, out_f)

        conn = get_conn()
        cursor = conn.cursor()
        count = 0
        count_updated = 0
        count_new = 0

        cursor.execute("PRAGMA table_info(alumnos)")
        al_cols = [c[1] for c in cursor.fetchall()]
        has_repitiente = 'repitiente' in al_cols

        for alumno in data:
            ced = (alumno.get('cedula') or '').strip()
            if not ced:
                continue  # Ignorar alumnos sin cédula — no se pueden identificar
            cursor.execute("SELECT id FROM alumnos WHERE TRIM(cedula) = ?", (ced,))
            existing = cursor.fetchone()

            nuevo_nivel = alumno.get('nivel', target_nivel or 'primaria')
            tipo = alumno.get('tipo', 'Regular')
            ingreso_periodo = alumno.get('ingreso_periodo')
            repitiente = alumno.get('repitiente', 0)

            if existing:
                # Alumno ya existe → ACTUALIZAR (nunca duplicar)
                new_id = existing[0]
                count_updated += 1
                if has_repitiente:
                    cursor.execute("""
                        UPDATE alumnos SET 
                            nombre = ?, apellido = ?, nivel = ?, tipo = ?, ingreso_periodo = ?,
                            direccion = ?, ciudad = ?, estado_residencia = ?, telefono_casa = ?, repitiente = ?
                        WHERE id = ?
                    """, (
                        alumno['nombre'], alumno['apellido'], nuevo_nivel, tipo, ingreso_periodo,
                        alumno.get('direccion'), alumno.get('ciudad'), alumno.get('estado_residencia'), alumno.get('telefono_casa'), repitiente,
                        new_id
                    ))
                else:
                    cursor.execute("""
                        UPDATE alumnos SET 
                            nombre = ?, apellido = ?, nivel = ?, tipo = ?, ingreso_periodo = ?,
                            direccion = ?, ciudad = ?, estado_residencia = ?, telefono_casa = ?
                        WHERE id = ?
                    """, (
                        alumno['nombre'], alumno['apellido'], nuevo_nivel, tipo, ingreso_periodo,
                        alumno.get('direccion'), alumno.get('ciudad'), alumno.get('estado_residencia'), alumno.get('telefono_casa'),
                        new_id
                    ))
            else:
                # Alumno nuevo → INSERTAR
                count_new += 1
                if has_repitiente:
                    cursor.execute("""
                        INSERT INTO alumnos (cedula, nombre, apellido, nivel, tipo, ingreso_periodo, direccion, ciudad, estado_residencia, telefono_casa, repitiente)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, (
                        ced, alumno['nombre'], alumno['apellido'], nuevo_nivel, tipo, ingreso_periodo,
                        alumno.get('direccion'), alumno.get('ciudad'), alumno.get('estado_residencia'), alumno.get('telefono_casa'), repitiente
                    ))
                else:
                    cursor.execute("""
                        INSERT INTO alumnos (cedula, nombre, apellido, nivel, tipo, ingreso_periodo, direccion, ciudad, estado_residencia, telefono_casa)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, (
                        ced, alumno['nombre'], alumno['apellido'], nuevo_nivel, tipo, ingreso_periodo,
                        alumno.get('direccion'), alumno.get('ciudad'), alumno.get('estado_residencia'), alumno.get('telefono_casa')
                    ))
                new_id = cursor.lastrowid

            # Familiares
            for fam in alumno.get('familiares', []):
                cursor.execute("SELECT id FROM familiares WHERE alumno_id = ? AND nombre = ? AND apellido = ?", (new_id, fam['nombre'], fam['apellido']))
                if not cursor.fetchone():
                    cursor.execute("""
                        INSERT INTO familiares (alumno_id, nombre, apellido, cedula, telefono, parentesco)
                        VALUES (?, ?, ?, ?, ?, ?)
                    """, (
                        new_id, fam['nombre'], fam['apellido'], fam.get('cedula'), fam.get('telefono'), fam.get('parentesco', 'Padre/Madre')
                    ))

            # Notas
            for nota in alumno.get('notas', []):
                fname = ''
                if 'archivo_zip_path' in nota:
                    fname = os.path.basename(nota['archivo_zip_path'])
                if not fname and nota.get('archivo_ruta'):
                    fname = os.path.basename(nota['archivo_ruta'])

                new_ruta = os.path.join('uploads', fname) if fname else nota.get('archivo_ruta', '')

                cursor.execute("SELECT id FROM notas WHERE alumno_id = ? AND periodo = ?", (new_id, nota['periodo']))
                n_exist = cursor.fetchone()
                if n_exist:
                    cursor.execute(
                        "UPDATE notas SET archivo_nombre = ?, archivo_ruta = ?, anio = ? WHERE id = ?",
                        (nota['archivo_nombre'], new_ruta, nota.get('anio'), n_exist[0])
                    )
                else:
                    cursor.execute(
                        "INSERT INTO notas (alumno_id, periodo, archivo_nombre, archivo_ruta, anio) VALUES (?, ?, ?, ?, ?)",
                        (new_id, nota['periodo'], nota['archivo_nombre'], new_ruta, nota.get('anio'))
                    )

            count += 1

        conn.commit()
        conn.close()

        return {
            'success': True,
            'count': count,
            'count_updated': count_updated,
            'count_new': count_new,
            'filename': filename
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def get_latest_backups_summary():
    """Devuelve los últimos respaldos encontrados para Bachillerato y Primaria/Preescolar."""
    try:
        backups_res = get_cloud_backups()
        if not backups_res.get('success'):
            return {'success': False, 'error': backups_res.get('error', 'Error al consultar la nube')}

        backups = backups_res.get('backups', [])
        latest_bach = next((b for b in backups if 'Bachillerato' in b.get('nivel', '') or 'Bachillerato' in b['filename']), None)
        latest_prim = next((b for b in backups if 'Primaria' in b.get('nivel', '') or 'Primaria' in b['filename']), None)
        latest_todos = next((b for b in backups if b.get('nivel') in ('Todos', 'General') or 'Todos' in b['filename']), None)

        return {
            'success': True,
            'latest_bachillerato': latest_bach,
            'latest_primaria': latest_prim,
            'latest_todos': latest_todos,
            'has_any': bool(latest_bach or latest_prim or latest_todos)
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def restore_latest_cloud_backup(target_nivel=None):
    """Encuentra y restaura los últimos respaldos de Primaria y Bachillerato al mismo tiempo."""
    try:
        backups_res = get_cloud_backups(target_nivel)
        if not backups_res.get('success'):
            return {'success': False, 'error': backups_res.get('error', 'Error al consultar la nube.')}

        backups = backups_res.get('backups', [])
        if not backups:
            return {'success': False, 'error': 'No se encontró ningún archivo de respaldo en Cloudflare R2.'}

        latest_bach = next((b for b in backups if 'Bachillerato' in b.get('nivel', '') or 'Bachillerato' in b['filename']), None)
        latest_prim = next((b for b in backups if 'Primaria' in b.get('nivel', '') or 'Primaria' in b['filename']), None)
        latest_todos = next((b for b in backups if b.get('nivel') in ('Todos', 'General') or 'Todos' in b['filename']), None)

        # Determinar cuáles archivos restaurar para cubrir ambos niveles
        targets = []
        if latest_todos and (not latest_bach or latest_todos['mtime'] >= latest_bach['mtime']) and (not latest_prim or latest_todos['mtime'] >= latest_prim['mtime']):
            targets.append(latest_todos)
        else:
            if latest_bach:
                targets.append(latest_bach)
            if latest_prim:
                targets.append(latest_prim)
            if not targets and latest_todos:
                targets.append(latest_todos)

        if not targets and backups:
            targets.append(backups[0])

        total_restored = 0
        total_updated = 0
        total_new = 0
        details = []

        for item in targets:
            fname = item['filename']
            res = restore_from_cloud(fname)
            if res.get('success'):
                count = res.get('count', 0)
                c_upd = res.get('count_updated', 0)
                c_new = res.get('count_new', 0)
                total_restored += count
                total_updated += c_upd
                total_new += c_new
                details.append({
                    'filename': fname,
                    'nivel': item.get('nivel', 'General'),
                    'fecha': item.get('fecha', ''),
                    'count': count,
                    'count_updated': c_upd,
                    'count_new': c_new
                })
            else:
                return {'success': False, 'error': f"Error al restaurar {fname}: {res.get('error')}"}

        return {
            'success': True,
            'count': total_restored,
            'count_updated': total_updated,
            'count_new': total_new,
            'restored_files': [t['filename'] for t in targets],
            'details': details
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

@eel.expose
def delete_cloud_backup(filename):
    """Elimina un archivo de respaldo de Cloudflare R2 y todos sus rastros locales."""
    try:
        filename = os.path.basename(filename)
        if not filename.lower().endswith('.zip'):
            return {'success': False, 'error': 'Solo se pueden eliminar archivos de respaldo .zip'}

        # 1. Eliminar de Cloudflare R2
        try:
            s3 = get_r2_client()
            s3.delete_object(Bucket=R2_BUCKET, Key=filename)
        except Exception as e_s3:
            return {'success': False, 'error': f'Error al eliminar en Cloudflare R2: {str(e_s3)}'}

        # 2. Eliminar copia local: buscar en todas las ubicaciones posibles
        search_dirs = [
            get_local_backups_dir(),
            DATA_DIR,
            os.path.dirname(DATA_DIR),
        ]
        deleted_local = []
        for d in search_dirs:
            candidate = os.path.join(os.path.abspath(d), filename)
            if os.path.exists(candidate):
                try:
                    os.remove(candidate)
                    deleted_local.append(candidate)
                except Exception:
                    pass

        return {
            'success': True,
            'filename': filename,
            'deleted_local': deleted_local,
            'message': f'Respaldo "{filename}" eliminado de Cloudflare R2 exitosamente.'
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

import webview
import socket

def get_free_port():
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.bind(("", 0))
    port = s.getsockname()[1]
    s.close()
    return port

if __name__ == '__main__':
    init_db()
    
    import threading

    # Conseguir un puerto libre automáticamente para evitar el error "Address already in use"
    port = get_free_port()
    
    def run_eel():
        # Iniciar Eel de fondo desactivando su apertura de navegador integrada (mode=None)
        eel.start('index.html', mode=None, host='localhost', port=port)

    # Lanzar Eel en un hilo daemon
    eel_thread = threading.Thread(target=run_eel, daemon=True)
    eel_thread.start()
    
    import time
    time.sleep(1) # Dar tiempo a que Eel levante el servidor antes de abrir la UI

    # Abrir una ventana nativa de escritorio con pywebview usando qt
    webview.create_window('República de Indonesia', f'http://localhost:{port}/index.html', width=1024, height=768)
    webview.start()
