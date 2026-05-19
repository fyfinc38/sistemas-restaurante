const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const path = require('path');

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.')); // Servir archivos estáticos (HTML, CSS, JS)

// Configuración de base de datos PostgreSQL (para Render)
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

// ============ API ENDPOINTS ============

// Obtener configuración del restaurante
app.get('/api/get_config', async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM configuracion WHERE id = 1");
        if(result.rows.length === 0) {
            await pool.query("INSERT INTO configuracion (id, nombre, logo) VALUES (1, 'Mi Restaurante', '🍽️')");
            res.json({ nombre: 'Mi Restaurante', logo: '🍽️' });
        } else {
            res.json(result.rows[0]);
        }
    } catch(e) {
        // Si no hay base de datos, devolver valores por defecto
        res.json({ nombre: 'Mi Restaurante', logo: '🍽️' });
    }
});

// Guardar configuración
app.post('/api/save_config', async (req, res) => {
    const { nombre, logo } = req.body;
    try {
        await pool.query("UPDATE configuracion SET nombre = $1, logo = $2 WHERE id = 1", [nombre, logo]);
        res.json({ success: true });
    } catch(e) {
        res.json({ success: false, error: e.message });
    }
});

// Obtener menú
app.get('/api/get_menu', async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM productos ORDER BY categoria, nombre");
        res.json(result.rows);
    } catch(e) {
        // Si no hay base de datos, devolver productos por defecto
        res.json([
            { id: 1, nombre: "Punta de anca", precio: 15000, categoria: "Carnes" },
            { id: 2, nombre: "Pechuga de pollo", precio: 12000, categoria: "Carnes" },
            { id: 3, nombre: "Chorizo", precio: 5000, categoria: "Carnes" },
            { id: 4, nombre: "Papas criollas", precio: 8000, categoria: "Acompañamientos" },
            { id: 5, nombre: "Ensalada", precio: 7000, categoria: "Acompañamientos" },
            { id: 6, nombre: "Cerveza", precio: 4000, categoria: "Bebidas" }
        ]);
    }
});

// Agregar producto
app.post('/api/add_producto', async (req, res) => {
    const { nombre, precio, categoria } = req.body;
    try {
        const result = await pool.query(
            "INSERT INTO productos (nombre, precio, categoria) VALUES ($1, $2, $3) RETURNING id",
            [nombre, precio, categoria]
        );
        res.json({ success: true, id: result.rows[0].id });
    } catch(e) {
        res.json({ success: false, error: e.message });
    }
});

// Eliminar producto
app.delete('/api/delete_producto/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query("DELETE FROM productos WHERE id = $1", [id]);
        res.json({ success: true });
    } catch(e) {
        res.json({ success: false, error: e.message });
    }
});

// Agregar venta
app.post('/api/add_venta', async (req, res) => {
    const { cliente, monto, producto, mesa, metodo_pago, propina, items } = req.body;
    try {
        await pool.query(
            "INSERT INTO ventas (cliente, monto, producto, mesa, metodo_pago, propina, items) VALUES ($1, $2, $3, $4, $5, $6, $7)",
            [cliente, monto, producto, mesa, metodo_pago, propina, JSON.stringify(items)]
        );
        res.json({ success: true });
    } catch(e) {
        res.json({ success: false, error: e.message });
    }
});

// Obtener ventas
app.get('/api/get_ventas', async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM ventas ORDER BY id DESC LIMIT 100");
        res.json(result.rows);
    } catch(e) {
        res.json([]);
    }
});

// Obtener estadísticas
app.get('/api/get_stats', async (req, res) => {
    try {
        const totalVentas = await pool.query("SELECT COUNT(*) as count FROM ventas");
        const totalIngresos = await pool.query("SELECT SUM(monto + propina) as total FROM ventas");
        const totalPropinas = await pool.query("SELECT SUM(propina) as total FROM ventas");
        res.json({
            ventas: parseInt(totalVentas.rows[0].count) || 0,
            ingresos: parseInt(totalIngresos.rows[0].total) || 0,
            propinas: parseInt(totalPropinas.rows[0].total) || 0
        });
    } catch(e) {
        res.json({ ventas: 0, ingresos: 0, propinas: 0 });
    }
});

// Limpiar historial
app.delete('/api/clear_ventas', async (req, res) => {
    try {
        await pool.query("DELETE FROM ventas");
        res.json({ success: true });
    } catch(e) {
        res.json({ success: false, error: e.message });
    }
});

// Login admin
app.post('/api/login', async (req, res) => {
    const { usuario, password } = req.body;
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256').update(password).digest('hex');
    
    try {
        const result = await pool.query("SELECT * FROM usuarios WHERE usuario = $1 AND password = $2", [usuario, hash]);
        if(result.rows.length > 0) {
            req.session = { admin: true };
            res.json({ success: true });
        } else {
            res.json({ success: false, message: 'Credenciales incorrectas' });
        }
    } catch(e) {
        // Si no hay tabla de usuarios, permitir acceso con credenciales por defecto
        if(usuario === 'admin' && password === 'admin123') {
            res.json({ success: true });
        } else {
            res.json({ success: false, message: 'Credenciales incorrectas' });
        }
    }
});

// Iniciar servidor
app.listen(port, () => {
    console.log(`Servidor corriendo en http://localhost:${port}`);
});