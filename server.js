const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(__dirname));

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'ahorrometro'
});

db.connect((err) => {
  if (err) throw err;
  console.log('¡Conectado a la base de datos de XAMPP!');
});

function calcularFechaFin(inicio, duracion, unidad) {
  const fecha = new Date(inicio);
  if (unidad === 'dias') fecha.setDate(fecha.getDate() + duracion);
  if (unidad === 'semanas') fecha.setDate(fecha.getDate() + duracion * 7);
  if (unidad === 'meses') fecha.setMonth(fecha.getMonth() + duracion);
  return fecha;
}

// Crear nuevo presupuesto y desactivar los anteriores
app.post('/api/presupuestos', (req, res) => {
  const { monto_inicial, duracion, unidad } = req.body;
  const montoNum = parseFloat(monto_inicial);
  const duracionNum = parseInt(duracion, 10);

  if (!montoNum || montoNum <= 0 || !duracionNum || duracionNum <= 0) {
    return res.status(400).json({ error: 'Monto o duración inválidos' });
  }

  const inicio = new Date();
  const fin = calcularFechaFin(inicio, duracionNum, unidad);

  db.query('UPDATE presupuestos SET activo = 0', (errUpd) => {
    if (errUpd) return res.status(500).json({ error: errUpd.message });

    const sql = `
      INSERT INTO presupuestos (monto_inicial, duracion, unidad, fecha_inicio, fecha_fin, activo)
      VALUES (?, ?, ?, ?, ?, 1)
    `;
    db.query(sql, [montoNum, duracionNum, unidad, inicio, fin], (errIns, result) => {
      if (errIns) return res.status(500).json({ error: errIns.message });
      res.json({ id: result.insertId, mensaje: 'Presupuesto guardado' });
    });
  });
});

// Consultar presupuestos + total gastado en su periodo
app.get('/api/presupuestos', (req, res) => {
  const sql = `
    SELECT
      p.id,
      p.monto_inicial,
      p.duracion,
      p.unidad,
      p.fecha_inicio,
      p.fecha_fin,
      p.activo,
      COALESCE((
        SELECT SUM(h.total_general)
        FROM historial_listas h
        WHERE h.fecha BETWEEN p.fecha_inicio AND p.fecha_fin
      ), 0) AS total_gastado
    FROM presupuestos p
    ORDER BY p.id DESC
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });

    const historial = results.map((p) => {
      const inicial = parseFloat(p.monto_inicial) || 0;
      const gastado = parseFloat(p.total_gastado) || 0;
      const diff = inicial - gastado;
      return {
        ...p,
        monto_inicial: inicial,
        total_gastado: gastado,
        ahorro: diff >= 0 ? diff : 0,
        exceso: diff < 0 ? Math.abs(diff) : 0,
        vencido: new Date() > new Date(p.fecha_fin)
      };
    });

    const activo = historial.find((p) => Number(p.activo) === 1) || null;
    res.json({ activo, historial });
  });
});

// Guardar lista en historial_listas
app.post('/api/guardar-lista', (req, res) => {
  const { totalGeneral } = req.body;
  const totalNum = parseFloat(totalGeneral);

  if (isNaN(totalNum) || totalNum <= 0) {
    return res.status(400).json({ error: 'El total no es válido o la lista está vacía' });
  }

  const query = 'INSERT INTO historial_listas (total_general) VALUES (?)';

  db.query(query, [totalNum], (err, result) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Error al guardar en la base de datos' });
    }
    res.json({ mensaje: '¡Total guardado con éxito!', id: result.insertId });
  });
});

// Historial normal + comparativa uno a uno contra el presupuesto del periodo
app.get('/api/historial', (req, res) => {
  const sqlListas = `
    SELECT
      h.id,
      h.total_general,
      h.fecha,
      p.id AS presupuesto_id,
      p.monto_inicial AS presupuesto_tope,
      p.duracion AS presupuesto_duracion,
      p.unidad AS presupuesto_unidad,
      COALESCE((
        SELECT SUM(h2.total_general)
        FROM historial_listas h2
        WHERE h2.fecha BETWEEN p.fecha_inicio AND p.fecha_fin
          AND h2.id <= h.id
      ), 0) AS acumulado_hasta_compra
    FROM historial_listas h
    LEFT JOIN presupuestos p
      ON h.fecha BETWEEN p.fecha_inicio AND p.fecha_fin
    ORDER BY h.fecha DESC, h.id DESC
  `;

  const sqlPresupuestos = `
    SELECT
      p.id,
      p.monto_inicial,
      p.duracion,
      p.unidad,
      p.fecha_inicio,
      p.fecha_fin,
      p.activo,
      COALESCE((
        SELECT SUM(h.total_general)
        FROM historial_listas h
        WHERE h.fecha BETWEEN p.fecha_inicio AND p.fecha_fin
      ), 0) AS total_gastado
    FROM presupuestos p
    ORDER BY p.id DESC
  `;

  db.query(sqlListas, (errL, listas) => {
    if (errL) return res.status(500).json({ error: errL.message });

    db.query(sqlPresupuestos, (errP, presupuestos) => {
      if (errP) return res.status(500).json({ error: errP.message });

      const listasCalc = listas.map((item) => {
        const tienePresupuesto = item.presupuesto_id !== null && item.presupuesto_tope !== null;
        const tope = tienePresupuesto ? parseFloat(item.presupuesto_tope) : null;
        const acumulado = tienePresupuesto ? parseFloat(item.acumulado_hasta_compra) : null;
        const restante = tienePresupuesto ? tope - acumulado : null;

        return {
          ...item,
          restante_tras_compra: restante
        };
      });

      const presupuestosCalc = presupuestos.map((p) => {
        const inicial = parseFloat(p.monto_inicial) || 0;
        const gastado = parseFloat(p.total_gastado) || 0;
        const diff = inicial - gastado;
        return {
          ...p,
          monto_inicial: inicial,
          total_gastado: gastado,
          ahorro: diff >= 0 ? diff : 0,
          exceso: diff < 0 ? Math.abs(diff) : 0,
          vencido: new Date() > new Date(p.fecha_fin)
        };
      });

      res.json({ listas: listasCalc, presupuestos: presupuestosCalc });
    });
  });
});

// Eliminar registro del historial
app.delete('/api/historial/:id', (req, res) => {
  const { id } = req.params;
  db.query('DELETE FROM historial_listas WHERE id = ?', [id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ mensaje: 'Registro eliminado' });
  });
});

// Eliminar un presupuesto y las compras guardadas en su rango de fechas
app.delete('/api/presupuestos/:id', (req, res) => {
  const { id } = req.params;

  db.query('SELECT * FROM presupuestos WHERE id = ?', [id], (errSel, rows) => {
    if (errSel) return res.status(500).json({ error: errSel.message });
    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'Presupuesto no encontrado' });
    }

    const p = rows[0];
    const eraActivo = Number(p.activo) === 1;

    db.query('DELETE FROM historial_listas WHERE fecha BETWEEN ? AND ?', [p.fecha_inicio, p.fecha_fin], (errListas) => {
      if (errListas) return res.status(500).json({ error: errListas.message });

      db.query('DELETE FROM presupuestos WHERE id = ?', [id], (errDel) => {
        if (errDel) return res.status(500).json({ error: errDel.message });

        if (eraActivo) {
          const activarUltimoSql = `
            UPDATE presupuestos
            SET activo = 1
            WHERE id = (SELECT id FROM (SELECT id FROM presupuestos ORDER BY id DESC LIMIT 1) AS t)
          `;
          db.query(activarUltimoSql, () => {
            res.json({ mensaje: 'Presupuesto y listas del periodo eliminados' });
          });
        } else {
          res.json({ mensaje: 'Presupuesto y listas del periodo eliminados' });
        }
      });
    });
  });
});

app.listen(3000, '0.0.0.0', () => {
  console.log('Servidor corriendo en http://localhost:3000');
});