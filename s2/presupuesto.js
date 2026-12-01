const STORAGE_KEY = 'ahorrometro_presupuestos_v2';
const COMPRAS_STORAGE_KEY = 'ahorrometro_compras';

const form = document.getElementById('presupuestoForm');
const tituloFormulario = document.getElementById('tituloFormulario');
const tipoSelect = document.getElementById('tipoSelect');
const campoDia = document.getElementById('campoDia');
const campoMes = document.getElementById('campoMes');
const campoAnio = document.getElementById('campoAnio');
const fechaDiaInput = document.getElementById('fechaDiaInput');
const fechaMesInput = document.getElementById('fechaMesInput');
const fechaAnioInput = document.getElementById('fechaAnioInput');
const avisoRepeticion = document.getElementById('avisoRepeticion');
const montoInput = document.getElementById('montoInput');
const btnGuardar = document.getElementById('btnGuardarPresupuesto');
const btnCancelar = document.getElementById('btnCancelarEdicion');
const presupuestosActivosEl = document.getElementById('presupuestosActivos');
const historialPresupuestosEl = document.getElementById('historialPresupuestos');

let editandoId = null;
let comprasCache = [];

const hoy = new Date();
const hoyYYYY = hoy.getFullYear();
const hoyMM = String(hoy.getMonth() + 1).padStart(2, '0');
const hoyDD = String(hoy.getDate()).padStart(2, '0');

fechaDiaInput.value = `${hoyYYYY}-${hoyMM}-${hoyDD}`;
fechaMesInput.value = `${hoyYYYY}-${hoyMM}`;
fechaAnioInput.value = String(hoyYYYY);

function leerEstadoLocal() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return {
                activos: { dia: null, mes: null, anio: null },
                pasados: []
            };
        }
        const parsed = JSON.parse(raw);
        return {
            activos: {
                dia: parsed.activos?.dia || null,
                mes: parsed.activos?.mes || null,
                anio: parsed.activos?.anio || null
            },
            pasados: Array.isArray(parsed.pasados) ? parsed.pasados : []
        };
    } catch {
        return {
            activos: { dia: null, mes: null, anio: null },
            pasados: []
        };
    }
}

function guardarEstadoLocal(estado) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
}

function obtenerPeriodoActual() {
    const tipo = tipoSelect.value;
    if (tipo === 'dia') {
        const valor = fechaDiaInput.value;
        return { tipo, periodo: valor, etiqueta: formatearPeriodo('dia', valor) };
    }
    if (tipo === 'mes') {
        const valor = fechaMesInput.value;
        return { tipo, periodo: valor, etiqueta: formatearPeriodo('mes', valor) };
    }
    const valor = String(fechaAnioInput.value || '').trim();
    return { tipo, periodo: valor, etiqueta: formatearPeriodo('anio', valor) };
}

function formatearPeriodo(tipo, periodo) {
    if (!periodo) return '-';
    if (tipo === 'dia') {
        const [y, m, d] = periodo.split('-').map(Number);
        if (!y || !m || !d) return periodo;
        return new Date(y, m - 1, d).toLocaleDateString('es-MX', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
    }
    if (tipo === 'mes') {
        const [y, m] = periodo.split('-').map(Number);
        if (!y || !m) return periodo;
        return new Date(y, m - 1, 1).toLocaleDateString('es-MX', {
            month: 'long',
            year: 'numeric'
        });
    }
    return `Año ${periodo}`;
}

function etiquetaTipo(tipo) {
    if (tipo === 'dia') return 'Día';
    if (tipo === 'mes') return 'Mes';
    return 'Año';
}

function actualizarCamposPeriodo() {
    const tipo = tipoSelect.value;
    campoDia.classList.toggle('oculto', tipo !== 'dia');
    campoMes.classList.toggle('oculto', tipo !== 'mes');
    campoAnio.classList.toggle('oculto', tipo !== 'anio');

    fechaDiaInput.required = tipo === 'dia';
    fechaMesInput.required = tipo === 'mes';
    fechaAnioInput.required = tipo === 'anio';

    verificarRepeticion();
}

function verificarRepeticion() {
    const estado = leerEstadoLocal();
    const { tipo, periodo, etiqueta } = obtenerPeriodoActual();

    if (!periodo) {
        avisoRepeticion.classList.add('oculto');
        return;
    }

    const coincideActivo = estado.activos[tipo] &&
        estado.activos[tipo].periodo === periodo &&
        estado.activos[tipo].id !== editandoId;

    const vecesEnPasados = estado.pasados.filter(
        (p) => p.tipo === tipo && p.periodo === periodo && p.id !== editandoId
    ).length;

    if (coincideActivo || vecesEnPasados > 0) {
        const partes = [];
        if (coincideActivo) partes.push('ya está en tu presupuesto actual');
        if (vecesEnPasados > 0) {
            partes.push(`ya apareció ${vecesEnPasados} ${vecesEnPasados === 1 ? 'vez' : 'veces'} en tu historial pasado`);
        }
        avisoRepeticion.textContent = `⚠️ Periodo repetido (${etiqueta}): ${partes.join(' y ')}.`;
        avisoRepeticion.classList.remove('oculto');
    } else {
        avisoRepeticion.classList.add('oculto');
    }
}

function calcularGastadoPeriodo(tipo, periodo) {
    if (!periodo || !Array.isArray(comprasCache)) return 0;

    return comprasCache.reduce((acc, compra) => {
        const fechaRaw = compra.fecha || compra.created_at;
        if (!fechaRaw) return acc;
        const f = new Date(fechaRaw);
        if (isNaN(f.getTime())) return acc;

        const y = String(f.getFullYear());
        const m = String(f.getMonth() + 1).padStart(2, '0');
        const d = String(f.getDate()).padStart(2, '0');

        let coincide = false;
        if (tipo === 'dia') coincide = `${y}-${m}-${d}` === periodo;
        else if (tipo === 'mes') coincide = `${y}-${m}` === periodo;
        else if (tipo === 'anio') coincide = y === periodo;

        if (!coincide) return acc;
        const monto = parseFloat(compra.total_general ?? compra.total ?? 0) || 0;
        return acc + monto;
    }, 0);
}

async function cargarComprasParaCalculo() {
    let locales = [];
    try {
        locales = JSON.parse(localStorage.getItem(COMPRAS_STORAGE_KEY) || '[]');
        if (!Array.isArray(locales)) locales = [];
    } catch {
        locales = [];
    }

    try {
        const res = await fetch('http://localhost:3000/api/historial');
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.listas) && data.listas.length > 0) {
                comprasCache = data.listas;
                return;
            }
        }
    } catch {
        // Si el backend no responde, usamos compras locales si existen
    }
    comprasCache = locales;
}

function iniciarEdicion(tipo) {
    const estado = leerEstadoLocal();
    const actual = estado.activos[tipo];
    if (!actual) return;

    editandoId = actual.id;
    tipoSelect.value = actual.tipo;
    actualizarCamposPeriodo();

    if (actual.tipo === 'dia') fechaDiaInput.value = actual.periodo;
    if (actual.tipo === 'mes') fechaMesInput.value = actual.periodo;
    if (actual.tipo === 'anio') fechaAnioInput.value = actual.periodo;

    montoInput.value = Number(actual.monto).toFixed(2);
    tituloFormulario.textContent = `Editando Presupuesto de ${etiquetaTipo(actual.tipo)}`;
    btnGuardar.textContent = 'Actualizar Presupuesto';
    btnCancelar.classList.remove('oculto');
    verificarRepeticion();
    montoInput.focus();
}

function limpiarEdicion() {
    editandoId = null;
    tituloFormulario.textContent = 'Configurar Presupuesto';
    btnGuardar.textContent = 'Guardar Presupuesto';
    btnCancelar.classList.add('oculto');
    montoInput.value = '';
    verificarRepeticion();
}

function eliminarPasado(id) {
    const estado = leerEstadoLocal();
    estado.pasados = estado.pasados.filter((p) => p.id !== id);
    guardarEstadoLocal(estado);
    renderizar();
}

function eliminarActivo(tipo) {
    const estado = leerEstadoLocal();
    const actual = estado.activos[tipo];
    if (!actual) return;

    if (editandoId === actual.id) {
        limpiarEdicion();
    }
    estado.activos[tipo] = null;
    guardarEstadoLocal(estado);
    renderizar();
}

function renderizar() {
    const estado = leerEstadoLocal();
    const ordenTipos = ['dia', 'mes', 'anio'];

    const tarjetasActivas = ordenTipos
        .map((tipo) => estado.activos[tipo])
        .filter(Boolean);

    if (tarjetasActivas.length === 0) {
        presupuestosActivosEl.innerHTML = '<p class="mensaje-vacio">No tienes presupuestos configurados aún.</p>';
    } else {
        presupuestosActivosEl.innerHTML = tarjetasActivas.map((p) => {
            const monto = Number(p.monto) || 0;
            const gastado = calcularGastadoPeriodo(p.tipo, p.periodo);
            const diff = monto - gastado;
            const balanceHtml = diff < 0
                ? `<span class="dato-exceso">Pasado: -$${Math.abs(diff).toFixed(2)}</span>`
                : `<span class="dato-ahorro">Disponible: $${diff.toFixed(2)}</span>`;

            return `
                <div class="item-presupuesto">
                    <div class="fila-superior">
                        <div>
                            <span class="badge-tipo">${etiquetaTipo(p.tipo)}</span>
                            <strong>$${monto.toFixed(2)}</strong>
                        </div>
                        <div class="acciones-presupuesto">
                            <button type="button" class="btn-editar" data-editar-tipo="${p.tipo}">Editar</button>
                            <button type="button" class="btn-eliminar" data-eliminar-tipo="${p.tipo}" title="Quitar">✕</button>
                        </div>
                    </div>
                    <div class="fila-fechas">${formatearPeriodo(p.tipo, p.periodo)}</div>
                    <div class="fila-numeros">
                        <span>Gastado: <strong>$${gastado.toFixed(2)}</strong></span>
                        ${balanceHtml}
                    </div>
                </div>
            `;
        }).join('');
    }

    if (estado.pasados.length === 0) {
        historialPresupuestosEl.innerHTML = '<p class="mensaje-vacio">Aún no hay presupuestos pasados.</p>';
    } else {
        historialPresupuestosEl.innerHTML = estado.pasados.map((p) => {
            const monto = Number(p.monto) || 0;
            const gastado = calcularGastadoPeriodo(p.tipo, p.periodo);
            const diff = monto - gastado;
            const balanceHtml = diff < 0
                ? `<span class="dato-exceso">Pasado: -$${Math.abs(diff).toFixed(2)}</span>`
                : `<span class="dato-ahorro">Ahorro: $${diff.toFixed(2)}</span>`;

            return `
                <div class="item-presupuesto pasado">
                    <div class="fila-superior">
                        <div>
                            <span class="badge-pasado">${etiquetaTipo(p.tipo)}</span>
                            <strong>$${monto.toFixed(2)}</strong>
                        </div>
                        <div class="acciones-presupuesto">
                            <button type="button" class="btn-eliminar" data-eliminar-pasado="${p.id}" title="Eliminar del historial">✕</button>
                        </div>
                    </div>
                    <div class="fila-fechas">${formatearPeriodo(p.tipo, p.periodo)}</div>
                    <div class="fila-numeros">
                        <span>Gastado: <strong>$${gastado.toFixed(2)}</strong></span>
                        ${balanceHtml}
                    </div>
                </div>
            `;
        }).join('');
    }

    presupuestosActivosEl.querySelectorAll('[data-editar-tipo]').forEach((btn) => {
        btn.addEventListener('click', () => iniciarEdicion(btn.getAttribute('data-editar-tipo')));
    });

    presupuestosActivosEl.querySelectorAll('[data-eliminar-tipo]').forEach((btn) => {
        btn.addEventListener('click', () => eliminarActivo(btn.getAttribute('data-eliminar-tipo')));
    });

    historialPresupuestosEl.querySelectorAll('[data-eliminar-pasado]').forEach((btn) => {
        btn.addEventListener('click', () => eliminarPasado(btn.getAttribute('data-eliminar-pasado')));
    });

    verificarRepeticion();
}

form.addEventListener('submit', (e) => {
    e.preventDefault();

    const monto = parseFloat(montoInput.value);
    const { tipo, periodo } = obtenerPeriodoActual();

    if (!monto || monto <= 0 || !periodo) return;

    const estado = leerEstadoLocal();
    const anterior = estado.activos[tipo];

    if (editandoId && anterior && anterior.id === editandoId) {
        estado.activos[tipo] = {
            ...anterior,
            tipo,
            periodo,
            monto,
            actualizado_en: new Date().toISOString()
        };
    } else {
        if (anterior) {
            estado.pasados.unshift({
                ...anterior,
                archivado_en: new Date().toISOString()
            });
        }
        estado.activos[tipo] = {
            id: Date.now(),
            tipo,
            periodo,
            monto,
            creado_en: new Date().toISOString()
        };
    }

    guardarEstadoLocal(estado);
    limpiarEdicion();
    renderizar();
});

tipoSelect.addEventListener('change', actualizarCamposPeriodo);
fechaDiaInput.addEventListener('change', verificarRepeticion);
fechaMesInput.addEventListener('change', verificarRepeticion);
fechaAnioInput.addEventListener('input', verificarRepeticion);
btnCancelar.addEventListener('click', limpiarEdicion);

actualizarCamposPeriodo();
cargarComprasParaCalculo().finally(renderizar);