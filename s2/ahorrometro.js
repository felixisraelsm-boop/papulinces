const texto = document.getElementById('nombreInput');
const boton = document.getElementById('agregarBtn');
const lista = document.getElementById('listaNombres');
const total = document.getElementById('totalGeneral');
const guardarBtn = document.getElementById('guardarListaBtn');
const presupuestoWidget = document.getElementById('presupuestoWidget');
const presupuestoRestanteEl = document.getElementById('presupuestoRestante');
const avisoPlazoEl = document.getElementById('avisoPlazo');

let presupuestoActivo = null;

function verificarPlazoPresupuesto() {
    if (!presupuestoActivo || !presupuestoActivo.fecha_fin) {
        avisoPlazoEl.style.display = 'none';
        return;
    }

    if (Date.now() > new Date(presupuestoActivo.fecha_fin).getTime()) {
        const fechaFinStr = new Date(presupuestoActivo.fecha_fin).toLocaleDateString('es-MX', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
        avisoPlazoEl.style.display = 'block';
        avisoPlazoEl.innerHTML = `
            <strong>⚠️ Plazo vencido:</strong> Tu presupuesto de <strong>$${Number(presupuestoActivo.monto_inicial).toFixed(2)}</strong> terminó el <strong>${fechaFinStr}</strong>.
        `;
    } else {
        avisoPlazoEl.style.display = 'none';
    }
}

function actualizarPresupuestoEnTiempoReal(sumaActual) {
    if (!presupuestoActivo) {
        presupuestoWidget.classList.remove('excedido');
        presupuestoRestanteEl.textContent = 'Sin definir';
        return;
    }

    const disponibleBase = parseFloat(presupuestoActivo.monto_inicial) - parseFloat(presupuestoActivo.total_gastado || 0);
    const restante = disponibleBase - sumaActual;

    if (restante < 0) {
        presupuestoWidget.classList.add('excedido');
        presupuestoRestanteEl.textContent = `-$${Math.abs(restante).toFixed(2)} (Te pasaste)`;
    } else {
        presupuestoWidget.classList.remove('excedido');
        presupuestoRestanteEl.textContent = `$${restante.toFixed(2)}`;
    }
}

function cargarPresupuestoActivo() {
    fetch('http://localhost:3000/api/presupuestos')
        .then(res => res.json())
        .then(data => {
            presupuestoActivo = data.activo || null;
            verificarPlazoPresupuesto();
            sumarTotal();
        })
        .catch(() => {
            presupuestoActivo = null;
            sumarTotal();
        });
}

function sumarTotal() {
    let suma = 0;
    const subs = document.querySelectorAll('.subtotal-texto');

    subs.forEach(sub => {
        suma += parseFloat(sub.getAttribute('data-valor')) || 0;
    });

    total.textContent = `$${suma.toFixed(2)}`;
    actualizarPresupuestoEnTiempoReal(suma);
}

function agregar() {
    const val = texto.value.trim();

    if (val === "") {
        alert("Escribe un artículo.");
        texto.focus();
        return;
    }

    const li = document.createElement('li');

    const label = document.createElement('label');
    label.className = 'cr-wrapper';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';

    const crInput = document.createElement('div');
    crInput.className = 'cr-input';

    const spanNombre = document.createElement('span');
    spanNombre.textContent = val;

    label.appendChild(checkbox);
    label.appendChild(crInput);
    label.appendChild(spanNombre);

    const div = document.createElement('div');
    div.className = 'controles-derecha';

    const cant = document.createElement('input');
    cant.type = 'number';
    cant.className = 'input-cant';
    cant.step = 'any';
    cant.min = '0';
    cant.value = '1';

    const precio = document.createElement('input');
    precio.type = 'number';
    precio.className = 'input-precio';
    precio.step = '0.01';
    precio.min = '0';
    precio.placeholder = 'Precio';

    const sub = document.createElement('span');
    sub.className = 'subtotal-texto';
    sub.setAttribute('data-valor', '0');
    sub.textContent = '$0.00';

    const eliminar = document.createElement('button');
    eliminar.className = 'btn-eliminar';
    eliminar.textContent = '✕';
    eliminar.onclick = function() {
        lista.removeChild(li);
        sumarTotal();
    };

    function calcular() {
        const c = parseFloat(cant.value) || 0;
        const p = parseFloat(precio.value) || 0;
        const s = c * p;

        sub.setAttribute('data-valor', s);
        sub.textContent = `$${s.toFixed(2)}`;

        sumarTotal();
    }

    cant.addEventListener('input', calcular);
    precio.addEventListener('input', calcular);

    div.appendChild(cant);
    div.appendChild(precio);
    div.appendChild(sub);
    div.appendChild(eliminar);

    li.appendChild(label);
    li.appendChild(div);
    lista.appendChild(li);

    texto.value = "";
    texto.focus();
}

function guardarListaEnDB() {
    const itemsLi = lista.querySelectorAll('li');

    if (itemsLi.length === 0) {
        alert("La lista está vacía, agrega al menos un producto.");
        return;
    }

    const totalTexto = total.textContent.replace('$', '').trim();
    const totalGeneralNum = parseFloat(totalTexto) || 0;

    fetch('http://localhost:3000/api/guardar-lista', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            totalGeneral: totalGeneralNum
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.error) {
            alert("Hubo un error al guardar: " + data.error);
        } else {
            alert("¡Total de la lista guardado en el historial con su fecha!");
            lista.innerHTML = '';
            cargarPresupuestoActivo();
        }
    })
    .catch(error => {
        console.error('Error:', error);
        alert("No se pudo conectar con el servidor. Revisa si Node.js está encendido.");
    });
}

boton.addEventListener('click', agregar);

texto.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        agregar();
    }
});

if (guardarBtn) {
    guardarBtn.addEventListener('click', guardarListaEnDB);
}

cargarPresupuestoActivo();