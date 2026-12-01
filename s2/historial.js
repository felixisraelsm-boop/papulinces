document.addEventListener('DOMContentLoaded', () => {
    const lista = document.getElementById('listaHistorial');
    const resumenEl = document.getElementById('resumenCompras');
    const tipoFechaSelect = document.getElementById('tipoFechaSelect');
    const inputFiltroDia = document.getElementById('inputFiltroDia');
    const inputFiltroMes = document.getElementById('inputFiltroMes');
    const selectFiltroAnio = document.getElementById('selectFiltroAnio');
    const agruparPorSelect = document.getElementById('agruparPorSelect');

    let todasLasListas = [];
    let tipoFiltroFecha = 'todas';
    let modoAgrupacion = 'ninguno';

    const hoy = new Date();
    const hoyYYYY = hoy.getFullYear();
    const hoyMM = String(hoy.getMonth() + 1).padStart(2, '0');
    const hoyDD = String(hoy.getDate()).padStart(2, '0');
    inputFiltroDia.value = `${hoyYYYY}-${hoyMM}-${hoyDD}`;
    inputFiltroMes.value = `${hoyYYYY}-${hoyMM}`;

    function actualizarVisibilidadInputsFecha() {
        inputFiltroDia.classList.add('oculto');
        inputFiltroMes.classList.add('oculto');
        selectFiltroAnio.classList.add('oculto');

        if (tipoFiltroFecha === 'dia') {
            inputFiltroDia.classList.remove('oculto');
        } else if (tipoFiltroFecha === 'mes') {
            inputFiltroMes.classList.remove('oculto');
        } else if (tipoFiltroFecha === 'anio') {
            selectFiltroAnio.classList.remove('oculto');
        }
    }

    function obtenerGrupoFecha(fechaStr, modo) {
        const fecha = new Date(fechaStr);
        const y = fecha.getFullYear();
        const m = String(fecha.getMonth() + 1).padStart(2, '0');
        const d = String(fecha.getDate()).padStart(2, '0');

        if (modo === 'dia') {
            return {
                key: `${y}-${m}-${d}`,
                label: fecha.toLocaleDateString('es-MX', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric'
                }),
                sortVal: new Date(y, fecha.getMonth(), fecha.getDate()).getTime()
            };
        }

        if (modo === 'mes') {
            return {
                key: `${y}-${m}`,
                label: fecha.toLocaleDateString('es-MX', {
                    month: 'long',
                    year: 'numeric'
                }),
                sortVal: new Date(y, fecha.getMonth(), 1).getTime()
            };
        }

        if (modo === 'anio') {
            return {
                key: `${y}`,
                label: `Año ${y}`,
                sortVal: new Date(y, 0, 1).getTime()
            };
        }

        return { key: 'todos', label: '', sortVal: 0 };
    }

    function crearElementoCompra(item) {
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
                    cargarHistorial();
                }
            });
        };

        derecho.appendChild(totalSpan);
        derecho.appendChild(eliminar);

        li.appendChild(info);
        li.appendChild(derecho);
        return li;
    }

    function renderizarListas() {
        const filtradas = todasLasListas.filter((item) => {
            if (tipoFiltroFecha === 'todas') return true;

            const f = new Date(item.fecha);
            const y = String(f.getFullYear());
            const m = String(f.getMonth() + 1).padStart(2, '0');
            const d = String(f.getDate()).padStart(2, '0');

            if (tipoFiltroFecha === 'dia' && inputFiltroDia.value) {
                return `${y}-${m}-${d}` === inputFiltroDia.value;
            }
            if (tipoFiltroFecha === 'mes' && inputFiltroMes.value) {
                return `${y}-${m}` === inputFiltroMes.value;
            }
            if (tipoFiltroFecha === 'anio' && selectFiltroAnio.value) {
                return y === selectFiltroAnio.value;
            }

            return true;
        });

        const sumaFiltrada = filtradas.reduce((acc, i) => acc + (parseFloat(i.total_general) || 0), 0);
        resumenEl.innerHTML = `
            <span>Compras mostradas: <strong>${filtradas.length}</strong></span>
            <span>Total mostrado: <strong>$${sumaFiltrada.toFixed(2)}</strong></span>
        `;

        if (!filtradas.length) {
            lista.innerHTML = `<p class="mensaje-estado">No hay compras para esa selección.</p>`;
            return;
        }

        lista.innerHTML = '';

        if (modoAgrupacion === 'ninguno') {
            filtradas.forEach((item) => {
                lista.appendChild(crearElementoCompra(item));
            });
            return;
        }

        const gruposMap = new Map();
        filtradas.forEach((item) => {
            const grupoInfo = obtenerGrupoFecha(item.fecha, modoAgrupacion);
            if (!gruposMap.has(grupoInfo.key)) {
                gruposMap.set(grupoInfo.key, {
                    ...grupoInfo,
                    items: [],
                    subtotal: 0
                });
            }
            const grupo = gruposMap.get(grupoInfo.key);
            grupo.items.push(item);
            grupo.subtotal += parseFloat(item.total_general) || 0;
        });

        const gruposOrdenados = [...gruposMap.values()].sort((a, b) => b.sortVal - a.sortVal);

        gruposOrdenados.forEach((grupo) => {
            const wrapper = document.createElement('li');
            wrapper.className = 'grupo-historial';

            const header = document.createElement('div');
            header.className = 'grupo-header';
            header.innerHTML = `
                <span class="grupo-titulo">${grupo.label}</span>
                <span class="grupo-meta">${grupo.items.length} ${grupo.items.length === 1 ? 'compra' : 'compras'} · <strong>$${grupo.subtotal.toFixed(2)}</strong></span>
            `;

            const subLista = document.createElement('div');
            grupo.items.forEach((item) => {
                subLista.appendChild(crearElementoCompra(item));
            });

            wrapper.appendChild(header);
            wrapper.appendChild(subLista);
            lista.appendChild(wrapper);
        });
    }

    function cargarHistorial() {
        fetch('http://localhost:3000/api/historial')
            .then((res) => res.json())
            .then((data) => {
                if (data.error) {
                    lista.innerHTML = `<p class="mensaje-estado mensaje-error">Error al cargar el historial.</p>`;
                    return;
                }

                todasLasListas = data.listas || [];

                const valorActualAnio = selectFiltroAnio.value;
                const aniosSet = new Set([String(hoyYYYY)]);
                todasLasListas.forEach((item) => {
                    const y = new Date(item.fecha).getFullYear();
                    if (!isNaN(y)) aniosSet.add(String(y));
                });
                const aniosOrdenados = [...aniosSet].sort((a, b) => Number(b) - Number(a));
                selectFiltroAnio.innerHTML = aniosOrdenados
                    .map((y) => `<option value="${y}">${y}</option>`)
                    .join('');
                if (aniosOrdenados.includes(valorActualAnio)) {
                    selectFiltroAnio.value = valorActualAnio;
                }

                renderizarListas();
            })
            .catch(() => {
                lista.innerHTML = `<p class="mensaje-estado mensaje-error">No se pudo conectar con el servidor.</p>`;
            });
    }

    tipoFechaSelect.addEventListener('change', (e) => {
        tipoFiltroFecha = e.target.value;
        actualizarVisibilidadInputsFecha();
        renderizarListas();
    });

    inputFiltroDia.addEventListener('change', renderizarListas);
    inputFiltroMes.addEventListener('change', renderizarListas);
    selectFiltroAnio.addEventListener('change', renderizarListas);

    agruparPorSelect.addEventListener('change', (e) => {
        modoAgrupacion = e.target.value;
        renderizarListas();
    });

    actualizarVisibilidadInputsFecha();
    cargarHistorial();
});