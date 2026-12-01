const form = document.getElementById('presupuestoForm');
const montoInput = document.getElementById('montoInput');
const duracionInput = document.getElementById('duracionInput');
const unidadSelect = document.getElementById('unidadSelect');
const estadoDiv = document.getElementById('estadoActual');
const historialPresupuestosEl = document.getElementById('historialPresupuestos');

function formatearFecha(fechaStr) {
    if (!fechaStr) return '-';
    return new Date(fechaStr).toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
}

function eliminarPresupuesto(id) {
    const confirmar = confirm('¿Eliminar este presupuesto y las compras guardadas en su periodo?');
    if (!confirmar) return;

    fetch('http://localhost:3000/api/presupuestos/' + id, {
        method: 'DELETE'
    })
    .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error) {
            throw new Error(data.error || 'Error HTTP ' + res.status);
        }
        return data;
    })
    .then(() => {
        cargarPresupuestos();
    })
    .catch((err) => {
        console.error('Error al eliminar presupuesto:', err);
        alert('Error: ' + err.message);
    });
}

function cargarPresupuestos() {
    fetch('http://localhost:3000/api/presupuestos')
        .then(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || 'Error HTTP ' + res.status);
            }
            return data;
        })
        .then((data) => {
            if (!data.activo) {
                estadoDiv.className = 'estado-presupuesto';
                estadoDiv.innerHTML = 'No tienes un presupuesto activo en este momento.';
            } else {
                const a = data.activo;
                const inicial = Number(a.monto_inicial) || 0;
                const gastado = Number(a.total_gastado) || 0;
                const restante = inicial - gastado;

                estadoDiv.className = a.vencido ? 'estado-presupuesto alerta-vencido' : 'estado-presupuesto';
                estadoDiv.innerHTML =
                    '<div><strong>Presupuesto activo:</strong> $' + inicial.toFixed(2) + ' (' + a.duracion + ' ' + a.unidad + ')</div>' +
                    '<div><strong>Gastado en el periodo:</strong> $' + gastado.toFixed(2) + '</div>' +
                    '<div><strong>Restante actual:</strong> $' + restante.toFixed(2) + '</div>' +
                    '<div><strong>Vence:</strong> ' + formatearFecha(a.fecha_fin) + '</div>' +
                    (a.vencido ? '<div style="margin-top:6px; font-weight:bold;">⚠️ El plazo de este presupuesto ya venció.</div>' : '');
            }

            if (!historialPresupuestosEl) return;

            if (!Array.isArray(data.historial) || data.historial.length === 0) {
                historialPresupuestosEl.innerHTML = '<p class="mensaje-vacio">Aún no hay presupuestos registrados.</p>';
                return;
            }

            const mayorMonto = Math.max(...data.historial.map((item) => Number(item.monto_inicial) || 0));

            historialPresupuestosEl.innerHTML = data.historial.map((item) => {
                const inicial = Number(item.monto_inicial) || 0;
                const gastado = Number(item.total_gastado) || 0;
                const diff = inicial - gastado;
                const exceso = diff < 0 ? Math.abs(diff) : 0;
                const ahorro = diff >= 0 ? diff : 0;

                const balanceTexto = exceso > 0
                    ? '<span class="dato-exceso">Te pasaste: -$' + exceso.toFixed(2) + '</span>'
                    : '<span class="dato-ahorro">Ahorraste: $' + ahorro.toFixed(2) + '</span>';

                const badgeMayor = inicial === mayorMonto && data.historial.length > 1
                    ? '<span class="badge-mayor">Mayor monto</span>'
                    : '';

                const badgeEstado = item.activo
                    ? '<span class="badge-activo">Activo</span>'
                    : (item.vencido ? '<span class="badge-vencido">Vencido</span>' : '');

                return '<div class="item-presupuesto">' +
                    '<div class="fila-superior"><strong>Presupuesto: $' + inicial.toFixed(2) + '</strong>' +
                    '<div class="acciones-presupuesto">' + badgeEstado + ' ' + badgeMayor +
                    '<button type="button" class="btn-eliminar" onclick="eliminarPresupuesto(' + item.id + ')" title="Eliminar presupuesto">✕</button>' +
                    '</div></div>' +
                    '<div class="fila-fechas">' + item.duracion + ' ' + item.unidad + ' · ' +
                    formatearFecha(item.fecha_inicio) + ' – ' + formatearFecha(item.fecha_fin) + '</div>' +
                    '<div class="fila-numeros"><span>Gastado: <strong>$' + gastado.toFixed(2) +
                    '</strong></span>' + balanceTexto + '</div></div>';
            }).join('');
        })
        .catch((err) => {
            console.error('Error al cargar presupuestos:', err);
            estadoDiv.className = 'estado-presupuesto alerta-vencido';
            estadoDiv.textContent = 'No se pudo cargar/conectar: ' + err.message;
        });
}

form.addEventListener('submit', (e) => {
    e.preventDefault();

    fetch('http://localhost:3000/api/presupuestos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            monto_inicial: parseFloat(montoInput.value),
            duracion: parseInt(duracionInput.value, 10),
            unidad: unidadSelect.value
        })
    })
    .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error) {
            throw new Error(data.error || 'Error HTTP ' + res.status);
        }
        return data;
    })
    .then(() => {
        form.reset();
        cargarPresupuestos();
    })
    .catch((err) => {
        console.error('Error al guardar presupuesto:', err);
        alert('Error: ' + err.message);
    });
});

cargarPresupuestos();