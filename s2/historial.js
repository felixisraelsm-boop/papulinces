document.addEventListener('DOMContentLoaded', () => {
    const lista = document.getElementById('listaHistorial');
    const resumenEl = document.getElementById('resumenComparativa');
    const filtroBtns = document.querySelectorAll('.filtro-btn');
    const filtroPresupuestoSelect = document.getElementById('filtroPresupuestoSelect');
    const listaPresupuestosEl = document.getElementById('listaPresupuestos');
    const togglePresupuestosBtn = document.getElementById('togglePresupuestosBtn');

    let todasLasListas = [];
    let todosLosPresupuestos = [];
    let estadoFiltro = 'todas';
    let presupuestoSeleccionado = 'todos';

    function formatearCorto(fechaStr) {
        return new Date(fechaStr).toLocaleDateString('es-MX', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
    }

    function eliminarPresupuesto(id) {
        const confirmar = confirm('¿Eliminar este presupuesto y las compras guardadas en su periodo?');
        if (!confirmar) return;

        fetch(`http://localhost:3000/api/presupuestos/${id}`, {
            method: 'DELETE'
        })
        .then(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data.error) {
                throw new Error(data.error || `Error HTTP ${res.status}`);
            }
            return data;
        })
        .then(() => {
            if (String(presupuestoSeleccionado) === String(id)) {
                presupuestoSeleccionado = 'todos';
            }
            cargarTodo();
        })
        .catch((err) => {
            console.error('Error al eliminar presupuesto:', err);
            alert('Error: ' + err.message);
        });
    }

    function renderizarPresupuestos() {
        if (!todosLosPresupuestos.length) {
            listaPresupuestosEl.innerHTML = '<div class="mensaje-estado">Sin presupuestos registrados.</div>';
            return;
        }

        const maxMonto = Math.max(...todosLosPresupuestos.map((p) => p.monto_inicial));

        listaPresupuestosEl.innerHTML = todosLosPresupuestos.map((p) => {
            const balance = p.exceso > 0
                ? `<span class="badge-exceso">Pasado: -$${p.exceso.toFixed(2)}</span>`
                : `<span class="comparativa-ok">Ahorrado: $${p.ahorro.toFixed(2)}</span>`;

            const tagMayor = p.monto_inicial === maxMonto && todosLosPresupuestos.length > 1
                ? `<span class="badge-tag">Mayor tope</span>`
                : '';

            const tagEstado = p.activo
                ? `<span class="badge-tag">Activo</span>`
                : (p.vencido ? `<span class="badge-tag badge-exceso">Vencido</span>` : '');

            return `
                <div class="tarjeta-presupuesto">
                    <div class="tarjeta-top">
                        <strong>#${p.id} · Tope $${p.monto_inicial.toFixed(2)} (${p.duracion} ${p.unidad})</strong>
                        <div class="acciones-presupuesto">
                            ${tagEstado} ${tagMayor}
                            <button type="button" class="btn-eliminar btn-eliminar-pres" data-id="${p.id}" title="Eliminar presupuesto">✕</button>
                        </div>
                    </div>
                    <div class="comparativa-linea">
                        ${formatearCorto(p.fecha_inicio)} → ${formatearCorto(p.fecha_fin)} · Gastado: <strong>$${p.total_gastado.toFixed(2)}</strong>
                    </div>
                    <div class="comparativa-linea">${balance}</div>
                </div>
            `;
        }).join('');

        listaPresupuestosEl.querySelectorAll('.btn-eliminar-pres').forEach((btn) => {
            btn.addEventListener('click', () => {
                eliminarPresupuesto(btn.getAttribute('data-id'));
            });
        });
    }

    function renderizarListas() {
        const filtradas = todasLasListas.filter((item) => {
            const restante = item.restante_tras_compra !== null ? parseFloat(item.restante_tras_compra) : null;
            const tienePresupuesto = item.presupuesto_id !== null;

            if (presupuestoSeleccionado !== 'todos') {
                if (String(item.presupuesto_id) !== String(presupuestoSeleccionado)) return false;
            }

            if (estadoFiltro === 'ok') {
                return tienePresupuesto && restante !== null && restante >= 0;
            }
            if (estadoFiltro === 'exceso') {
                return tienePresupuesto && restante !== null && restante < 0;
            }
            return true;
        });

        const sumaFiltrada = filtradas.reduce((acc, i) => acc + (parseFloat(i.total_general) || 0), 0);
        resumenEl.innerHTML = `
            <span>Listas mostradas: <strong>${filtradas.length}</strong></span>
            <span>Suma del filtro: <strong>$${sumaFiltrada.toFixed(2)}</strong></span>
        `;

        if (!filtradas.length) {
            lista.innerHTML = `<p class="mensaje-estado">No hay listas que coincidan con el filtro.</p>`;
            return;
        }

        lista.innerHTML = '';

        filtradas.forEach((item) => {
            const fecha = new Date(item.fecha);
            const dia = fecha.toLocaleDateString('es-ES', { day: 'numeric' });
            const mes = fecha.toLocaleDateString('es-ES', { month: 'long' });
            const anio = fecha.toLocaleDateString('es-ES', { year: 'numeric' });

            const totalCompra = parseFloat(item.total_general) || 0;
            const tieneComp = item.presupuesto_id !== null && item.restante_tras_compra !== null;
            const restante = tieneComp ? parseFloat(item.restante_tras_compra) : null;
            const esExceso = tieneComp && restante < 0;

            let lineaComp = '<span class="comparativa-linea">Sin presupuesto asignado al guardar</span>';
            if (tieneComp) {
                const topeNum = parseFloat(item.presupuesto_tope) || 0;
                lineaComp = esExceso
                    ? `<span class="comparativa-linea comparativa-exceso">Presupuesto #${item.presupuesto_id} ($${topeNum.toFixed(2)}) · Pasado por $${Math.abs(restante).toFixed(2)}</span>`
                    : `<span class="comparativa-linea comparativa-ok">Presupuesto #${item.presupuesto_id} ($${topeNum.toFixed(2)}) · Quedaban $${restante.toFixed(2)}</span>`;
            }

            const li = document.createElement('li');
            li.className = `item-historial ${esExceso ? 'exceso-fila' : ''}`;

            const info = document.createElement('div');
            info.innerHTML = `
                <span class="registro-fecha">
                    ${dia} de ${mes} <span class="registro-anio">(${anio})</span>
                </span>
                <span class="registro-id">ID Registro: #${item.id}</span>
                ${lineaComp}
            `;

            const derecho = document.createElement('div');
            derecho.className = 'lado-derecho';

            const totalSpan = document.createElement('span');
            totalSpan.className = 'registro-total';
            totalSpan.textContent = `$${totalCompra.toFixed(2)}`;

            const eliminar = document.createElement('button');
            eliminar.className = 'btn-eliminar';
            eliminar.textContent = '✕';
            eliminar.onclick = function () {
                fetch(`http://localhost:3000/api/historial/${item.id}`, {
                    method: 'DELETE'
                })
                .then((res) => res.json())
                .then((data) => {
                    if (!data.error) {
                        cargarTodo();
                    }
                });
            };

            derecho.appendChild(totalSpan);
            derecho.appendChild(eliminar);

            li.appendChild(info);
            li.appendChild(derecho);
            lista.appendChild(li);
        });
    }

    function cargarTodo() {
        fetch('http://localhost:3000/api/historial')
            .then((res) => res.json())
            .then((data) => {
                if (data.error) {
                    lista.innerHTML = `<p class="mensaje-estado mensaje-error">Error al cargar el historial.</p>`;
                    return;
                }

                todasLasListas = data.listas || [];
                todosLosPresupuestos = data.presupuestos || [];

                const valorActualSelect = filtroPresupuestoSelect.value;
                filtroPresupuestoSelect.innerHTML = `<option value="todos">Todos los presupuestos</option>` +
                    todosLosPresupuestos.map((p) =>
                        `<option value="${p.id}">Presupuesto #${p.id} ($${p.monto_inicial.toFixed(2)})</option>`
                    ).join('');
                if ([...filtroPresupuestoSelect.options].some((o) => o.value === valorActualSelect)) {
                    filtroPresupuestoSelect.value = valorActualSelect;
                }

                renderizarListas();
                renderizarPresupuestos();
            })
            .catch(() => {
                lista.innerHTML = `<p class="mensaje-estado mensaje-error">No se pudo conectar con el servidor.</p>`;
            });
    }

    filtroBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            filtroBtns.forEach((b) => b.classList.remove('activo'));
            btn.classList.add('activo');
            estadoFiltro = btn.getAttribute('data-filtro');
            renderizarListas();
        });
    });

    filtroPresupuestoSelect.addEventListener('change', (e) => {
        presupuestoSeleccionado = e.target.value;
        renderizarListas();
    });

    togglePresupuestosBtn.addEventListener('click', () => {
        listaPresupuestosEl.style.display =
            listaPresupuestosEl.style.display === 'none' ? 'flex' : 'none';
    });

    cargarTodo();
});