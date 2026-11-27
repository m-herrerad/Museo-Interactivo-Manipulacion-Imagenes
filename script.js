// 1. Buscamos la introducción en el HTML
const intro = document.getElementById("intro");

// 2. Esta función abre el museo
function abrirMuseo() {
  // Si ya está abierta, no hacemos nada (evita doble clic)
  if (intro.classList.contains("abierta")) return;

  // Agregar la clase activa la transición definida en el CSS
  intro.classList.add("abierta");
  document.body.classList.add("museo-abierto");
}

// 3. Clic en cualquier parte de la introducción
intro.addEventListener("click", abrirMuseo);

// 4. Lo mismo con el teclado (Enter o barra espaciadora)
intro.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" || evento.key === " ") {
    evento.preventDefault();
    abrirMuseo();
  }
});

// 5. Cuando termina de moverse la imagen, ocultamos la introducción del todo
//    para que no tape ni bloquee nada de la pantalla principal
intro.addEventListener("transitionend", (evento) => {
  if (evento.target.classList.contains("intro_imagen") &&
    evento.propertyName === "transform") {
    intro.style.visibility = "hidden";
  }
});

// 6. Elegir una pieza
const camara = document.getElementById("camara");
const pantalla = document.querySelector(".pantalla");
const camaraImagen = document.querySelector(".camara_imagen");
const camaraInstruccion = document.querySelector(".instruccion");
const infoTexto = document.querySelector(".informacion_texto");

// Ruta de la imagen principal de una pieza: la que escribiste en data-imagen en el HTML
function imagenDe(pieza) {
  if (!pieza.dataset.imagen) console.warn(`La pieza "${pieza.id}" no tiene data-imagen en el HTML`);
  return pieza.dataset.imagen;
}

function elegirPieza(pieza) {
  // Si ya hay una pieza elegida, no hacemos nada
  if (document.body.classList.contains("pieza-elegida")) return;

  camaraImagen.alt = pieza.id;

  // Textos: la instrucción (debajo de la cámara) y la información (al dar 'set')
  camaraInstruccion.innerHTML = pieza.dataset.instruccion || "";
  infoTexto.innerHTML = pieza.dataset.infoTexto || "";

  // Cada pieza tiene un data-tipo en el HTML que dice qué interacción le toca
  const tipo = pieza.dataset.tipo;
  if (tipo === "borrar") {
    iniciarBorrado(pieza);
  } else if (tipo === "fotomontaje") {
    iniciarFotomontaje(pieza);
  } else if (tipo === "distorsion") {
    iniciarDistorsion(pieza);
  } else if (tipo === "libro") {
    iniciarLibro();
  } else {
    camaraImagen.src = imagenDe(pieza);
  }

  // "seleccionada" la deja en su sitio; "pieza-elegida" hace salir a las demás y entrar la cámara.
  // Con el libro, en cambio, desaparece todo (también la pieza elegida).
  if (tipo !== "libro") pieza.classList.add("seleccionada");
  document.body.classList.add("pieza-elegida");
}

document.querySelectorAll(".pieza").forEach((pieza) => {
  pieza.addEventListener("click", () => elegirPieza(pieza));

  // Lo mismo con el teclado
  pieza.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      elegirPieza(pieza);
    }
  });
});

// 7. BORRADO
//    Hay dos imágenes: la de arriba (se borra) y la de abajo (aparece).
//    - arriba: data-imagen       (en el HTML, en la pieza)
//    - abajo:  data-imagen-fondo (en el HTML, en la pieza)

const lienzo = document.querySelector(".lienzo");
const ctx = lienzo.getContext("2d");
const ANCHO = lienzo.width;     // 1124  (mismas proporciones que la pantalla de la cámara)
const ALTO = lienzo.height;     // 931
const RADIO = 40;               // tamaño del borrador (mitad del grosor del trazo)
const UMBRAL = 0.95;             // hay que borrar el 95% para pasar a la original

// "Máscara": un lienzo pequeño, invisible, donde dibujamos lo mismo que se borra.
// Sirve para medir cuánto se ha borrado sin leer la imagen original
// (que el navegador no deja leer cuando abres el archivo directo desde el computador).
const mascara = document.createElement("canvas");
mascara.width = 80;
mascara.height = 50;
const mctx = mascara.getContext("2d", { willReadFrequently: true });
const ESCALA_MASCARA = mascara.width / ANCHO;

let borrando = false;
let ultimoPunto = null;
let ultimaRevision = 0;

function iniciarBorrado(pieza) {
  // Limpiar estados anteriores
  camara.classList.remove("completada", "listo", "con-informacion");

  // Imagen inferior: la que queremos revelar
  camaraImagen.src = pieza.dataset.imagenFondo;

  // Activar el modo de borrado
  pantalla.classList.remove("modo-montaje");
  pantalla.classList.add("modo-borrar");

  // Limpiar el canvas
  lienzo.classList.remove("desvanecido");

  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, ANCHO, ALTO);

  mctx.clearRect(0, 0, mascara.width, mascara.height);

  // Imagen superior: la que vamos a borrar
  const superior = new Image();

  superior.onload = () => {
    ctx.globalCompositeOperation = "source-over";
    dibujarCubriendo(superior);
  };

  superior.onerror = () => {
    console.error("No se pudo cargar la imagen:", pieza.dataset.imagen);
  };

  superior.src = pieza.dataset.imagen;
}

// Dibuja la imagen llenando todo el lienzo (como object-fit: cover)
function dibujarCubriendo(img) {
  const escala = Math.max(ANCHO / img.width, ALTO / img.height);
  const w = img.width * escala;
  const h = img.height * escala;
  ctx.drawImage(img, (ANCHO - w) / 2, (ALTO - h) / 2, w, h);
}

// Convierte la posición del mouse a coordenadas del lienzo
function punto(evento) {
  const caja = lienzo.getBoundingClientRect();
  return {
    x: (evento.clientX - caja.left) * ANCHO / caja.width,
    y: (evento.clientY - caja.top) * ALTO / caja.height,
  };
}

// Borra una línea entre dos puntos
function trazo(a, b) {
  ctx.globalCompositeOperation = "destination-out";   // "destination-out" = borrar
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = RADIO * 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();

  // Lo mismo en la máscara pequeña
  mctx.strokeStyle = "#fff";
  mctx.lineCap = "round";
  mctx.lineWidth = RADIO * 2 * ESCALA_MASCARA;
  mctx.beginPath();
  mctx.moveTo(a.x * ESCALA_MASCARA, a.y * ESCALA_MASCARA);
  mctx.lineTo(b.x * ESCALA_MASCARA, b.y * ESCALA_MASCARA);
  mctx.stroke();
}

// ¿Ya se borró lo suficiente?
function revisarProgreso() {
  ultimaRevision = Date.now();
  if (camara.classList.contains("completada")) return;

  const datos = mctx.getImageData(0, 0, mascara.width, mascara.height).data;
  let borrados = 0;
  for (let i = 3; i < datos.length; i += 4) {
    if (datos[i] > 40) borrados++;
  }
  if (borrados / (mascara.width * mascara.height) >= UMBRAL) completarInteraccion();
}

// Cuando se completa cualquier interacción
function completarInteraccion() {
  camara.classList.add("completada");     // el botón 'set' empieza a latir
  lienzo.classList.add("desvanecido");    // lo que quedaba sin borrar se desvanece
  borrando = false;
}


lienzo.addEventListener("pointerdown", (evento) => {
  if (!pantalla.classList.contains("modo-borrar")) return;
  borrando = true;
  lienzo.setPointerCapture(evento.pointerId);
  ultimoPunto = punto(evento);
  trazo(ultimoPunto, ultimoPunto);
});

lienzo.addEventListener("pointermove", (evento) => {
  if (!borrando) return;
  const actual = punto(evento);
  trazo(ultimoPunto, actual);
  ultimoPunto = actual;
  if (Date.now() - ultimaRevision > 250) {
    revisarProgreso();
  }
});

["pointerup", "pointercancel", "lostpointercapture"].forEach((nombre) => {
  lienzo.addEventListener(nombre, () => {
    if (!borrando) return;
    borrando = false;
    revisarProgreso();
  });
});


// 8. BOTÓN 'SET' - para borrado cuando la imagen se borro 'completamente'
//    Muestra u oculta la información de la imagen.
document.querySelector(".boton_set").addEventListener("click", () => {
  // Fotomontaje armado: el primer 'set' lo transforma en la otra imagen
  if (camara.classList.contains("listo")) {
    transformarMontaje();
    return;
  }
  // Si la interacción está completa, 'set' muestra u oculta la información
  if (!camara.classList.contains("completada")) return;
  camara.classList.toggle("con-informacion");
});

// 9. FOTOMONTAJE 
//    Dentro de la pantalla aparece la imagen de fondo y las piezas en posiciones al azar.
//    Se hace clic en una pieza para elegirla y se mueve con las flechas de la cámara.
//    Cuando todas están en su sitio, el botón 'set' late; al presionarlo se transforma en otra imagen.
//
//    DATOS DE CADA FOTOMONTAJE (la clave es el id de la pieza en el HTML; solo sirve para encontrarla,
//    no tiene que ver con los nombres de los archivos, que se escriben completos abajo):
//      fondo     = imagen que queda detrás
//      resultado = imagen en la que se transforma al dar 'set'
//      piezas    = lista de piezas; cada una con
//                    imagen = ruta del archivo
//                    x, y   = dónde debe quedar su CENTRO (% de la pantalla de la cámara)
//                    ancho  = su ancho (% de la pantalla)
//    Las rutas, x, y y ancho de abajo son de EJEMPLO: cámbialos por los tuyos.
const FOTOMONTAJES = {
  general: {
    fondo: "Fotos/General_Fondo.png",
    resultado: "Fotos/Fotomontaje_1.png",
    piezas: [
      { imagen: "Fotos/General_Caballo.png", x: 65, y: 50, ancho: 65 },
      { imagen: "Fotos/General_Cara.png", x: 35, y: 55, ancho: 15 },
    ],
  },
  lincoln: {
    fondo: "Fotos/Lincoln_Original.png",
    resultado: "Fotos/Lincoln_Fotomontaje.png",
    piezas: [
      { imagen: "Fotos/Lincoln_Cabeza.png", x: 40, y: 50, ancho: 15 },
    ],
  },
};


const PASO_MONTAJE = 0.8;       // cuánto se mueve la pieza en cada "tic" de una flecha (en %)

const montaje = document.querySelector(".montaje");
const montajeResultado = document.querySelector(".montaje_resultado");
let piezasMontaje = [];         // [{ el, x, y, meta }]
let piezaActiva = null;

function iniciarFotomontaje(pieza) {
  const datos = FOTOMONTAJES[pieza.id];
  // Activar el estado del fotomontaje
  camara.classList.remove("completada", "listo", "con-informacion");
  camara.classList.add("montaje-activo");

  // Reiniciar las capas por si se inicia desde cero
  montaje.classList.remove("oculto");
  montaje.style.pointerEvents = "auto";
  montajeResultado.classList.remove("visible");

  if (!datos) {                 // si esta pieza aún no tiene datos, solo muestra su imagen
    camaraImagen.src = imagenDe(pieza);
    return;
  }

  camaraImagen.src = datos.fondo;
  montajeResultado.src = datos.resultado;
  pantalla.classList.add("modo-montaje");
  montaje.replaceChildren();

  const puestas = [];           // posiciones ya usadas, para que no caigan unas sobre otras
  piezasMontaje = datos.piezas.map((p, i) => {
    const el = document.createElement("img");
    el.className = "montaje_pieza";
    el.src = p.imagen;
    el.alt = `Pieza ${i + 1}`;
    el.draggable = false;
    el.style.width = p.ancho + "%";

    const objeto = { el, meta: p, ...posicionAlazar(p, puestas) };
    puestas.push(objeto);
    ponerPieza(objeto);
    el.addEventListener("click", () => elegirPiezaMontaje(objeto));
    montaje.appendChild(el);
    return objeto;
  });
}

// Una posición al azar que NO esté cerca del lugar correcto ni encima de otra pieza
function posicionAlazar(meta, puestas = []) {
  let x, y;
  for (let intento = 0; intento < 100; intento++) {
    x = 10 + Math.random() * 80;
    y = 10 + Math.random() * 80;
    const lejosDeSuSitio = Math.hypot(x - meta.x, y - meta.y) > 20;
    const sinTapar = puestas.every((q) => Math.hypot(x - q.x, y - q.y) > 18);
    if (lejosDeSuSitio && sinTapar) break;
  }
  return { x, y };
}

function ponerPieza(p) {
  p.el.style.left = p.x + "%";
  p.el.style.top = p.y + "%";
}

function elegirPiezaMontaje(p) {
  piezasMontaje.forEach((q) => q.el.classList.remove("activa"));
  p.el.classList.add("activa");
  piezaActiva = p;
}

function moverPieza(dx, dy) {
  if (!piezaActiva || !pantalla.classList.contains("modo-montaje")) return;
  piezaActiva.x = Math.min(100, Math.max(0, piezaActiva.x + dx));
  piezaActiva.y = Math.min(100, Math.max(0, piezaActiva.y + dy));
  ponerPieza(piezaActiva);
  revisarMontaje();
}

// Al dar 'set': las piezas se desvanecen y aparece la otra imagen
function transformarMontaje() {

  // Desactivar el estado de composición
  camara.classList.remove("listo", "montaje-activo");

  // Ocultar las piezas que acomodó el visitante
  montaje.classList.add("oculto");
  montaje.style.pointerEvents = "none";

  // Mostrar la imagen final
  montajeResultado.classList.add("visible");

  // Esperar 1.5 segundos antes de volver a activar SET
  setTimeout(() => {
    camara.classList.add("completada");
  }, 1500);
}

// Boton set fotomontaje

const botonSet = document.querySelector(".boton_set");

botonSet.addEventListener("click", () => {

  // Este listener solo funciona en modo fotomontaje
  if (!pantalla.classList.contains("modo-montaje")) return;

  // PRIMER CLIC: mostrar la imagen final
  if (!camara.classList.contains("completada")) {
    if (!montajeResultado.classList.contains("visible")) {
      transformarMontaje();
    }
    return;
  }

  // SEGUNDO CLIC: mostrar la información
  camara.classList.add("con-informacion");

});

// Flechas de la cámara: mantener presionado sigue moviendo la pieza
document.querySelectorAll(".boton_flecha").forEach((boton) => {
  const dx = Number(boton.dataset.dx) * PASO_MONTAJE;
  const dy = Number(boton.dataset.dy) * PASO_MONTAJE;
  let reloj = null;
  const parar = () => { clearInterval(reloj); reloj = null; };

  boton.addEventListener("pointerdown", (evento) => {
    evento.preventDefault();
    moverPieza(dx, dy);
    reloj = setInterval(() => moverPieza(dx, dy), 60);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((nombre) =>
    boton.addEventListener(nombre, parar)
  );

  // Con teclado (Enter sobre el botón): el clic llega con detail = 0
  boton.addEventListener("click", (evento) => {
    if (evento.detail === 0) moverPieza(dx, dy);
  });
});

// También se puede mover con las flechas del teclado
document.addEventListener("keydown", (evento) => {
  const direcciones = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  };
  const d = direcciones[evento.key];
  if (!d || !piezaActiva || !pantalla.classList.contains("modo-montaje")) return;
  evento.preventDefault();
  moverPieza(d[0] * PASO_MONTAJE, d[1] * PASO_MONTAJE);
});


// 10. EDICIÓN / DISTORSIÓN

// ELEMENTOS
const distorsion = document.querySelector("#distorsion");
const reitchOriginal = document.querySelector("#reitch_original");
const perillaDistorsion = document.querySelector("#perilla_distorsion");

// VARIABLES DE LA INTERACCIÓN
let arrastrandoDistorsion = false;
let posicionAnteriorDistorsion = 0;

let opacidadDistorsion = 1;
let rotacionPerilla = 0;

// SENSIBILIDAD
const sensibilidad = 0.003;
const sensibilidadRotacion = 1.2;


// INICIAR EL MODO DISTORSIÓN
function iniciarDistorsion(pieza) {

  // Limpiar estados anteriores
  camara.classList.remove(
    "completada",
    "listo",
    "con-informacion",
    "distorsion-lista"
  );

  pantalla.classList.remove("modo-borrar", "modo-montaje");

  // Activar distorsión en la CÁMARA
  camara.classList.add("modo-distorsion");

  // Reiniciar la imagen y la perilla
  opacidadDistorsion = 1;
  rotacionPerilla = 0;

  reitchOriginal.style.opacity = 1;
  perillaDistorsion.style.transform = "rotate(0deg)";

  // Imagen de referencia
  camaraImagen.src = imagenDe(pieza);

  // Reiniciar el arrastre
  arrastrandoDistorsion = false;
}


// INICIAR ARRASTRE DE LA PERILLA
perillaDistorsion.addEventListener("pointerdown", (evento) => {

  if (!camara.classList.contains("modo-distorsion")) return;
  if (camara.classList.contains("con-informacion")) return;

  evento.preventDefault();

  arrastrandoDistorsion = true;
  posicionAnteriorDistorsion = evento.clientX;

  // Permite seguir recibiendo el movimiento aunque el mouse salga de la perilla
  perillaDistorsion.setPointerCapture(evento.pointerId);

});


// MOVIMIENTO DEL MOUSE
perillaDistorsion.addEventListener("pointermove", (evento) => {

  if (!arrastrandoDistorsion) return;

  const movimiento = evento.clientX - posicionAnteriorDistorsion;

  posicionAnteriorDistorsion = evento.clientX;

  // Hacia la derecha: disminuye la opacidad
  // Hacia la izquierda: aumenta la opacidad
  opacidadDistorsion -= movimiento * sensibilidad;


  // Limitar la opacidad entre 0 y 1
  opacidadDistorsion = Math.max(0, Math.min(1, opacidadDistorsion));

  // Aplicar el cambio a la imagen original
  reitchOriginal.style.opacity = opacidadDistorsion;

  // Rotar la perilla
  rotacionPerilla += movimiento * sensibilidadRotacion;

  perillaDistorsion.style.transform =
    `rotate(${rotacionPerilla}deg)`;

  // Revisar si ya se alcanzó el objetivo
  revisarDistorsion();

});


// TERMINAR ARRASTRE
function detenerArrastreDistorsion() {
  arrastrandoDistorsion = false;
}

perillaDistorsion.addEventListener("pointerup", detenerArrastreDistorsion);
perillaDistorsion.addEventListener("pointercancel", detenerArrastreDistorsion);
perillaDistorsion.addEventListener("lostpointercapture", detenerArrastreDistorsion);


// REVISAR SI SE ALCANZÓ EL 15 %
function revisarDistorsion() {

  if (opacidadDistorsion < 0.15) {
    camara.classList.add("distorsion-lista");
  } else {
    camara.classList.remove("distorsion-lista");
  }

}


// BOTÓN SET
botonSet.addEventListener("click", () => {

  // Solo funciona en modo distorsión
  if (!camara.classList.contains("modo-distorsion")) return;

  // No permite acceder a la información antes de llegar al 15 %
  if (opacidadDistorsion > 0.15) return;

  // Mostrar información
  camara.classList.add("con-informacion");

});


// 11. LIBRO ABIERTO (Bibliografía)
function iniciarLibro() {
  document.body.classList.add("modo-libro");
}


// 12. BOTONES BACK

const botonBack = document.querySelector("#boton_back");
const botonBack2 = document.querySelector("#boton_back2");
const libro = document.querySelector("#libro");

let regresando = false;


// FUNCIÓN GENERAL PARA VOLVER AL MUSEO

function volverAlMuseo() {

    if (regresando) return;

    regresando = true;

    // Saber si estamos en la bibliografía
    const esBibliografia = document.body.classList.contains("modo-libro");

    // Ocultar información de la cámara
    camara.classList.remove("con-informacion");

    // Activar animación de regreso
    document.body.classList.add("volviendo");

    // Si estamos en una pieza normal, animar la cámara
    if (!esBibliografia) {
        camara.classList.add("volviendo");
    }
}


// Ambos botones ejecutan la misma función
botonBack.addEventListener("click", volverAlMuseo);
botonBack2.addEventListener("click", volverAlMuseo);


// LIMPIEZA GENERAL AL TERMINAR EL REGRESO

function finalizarRegreso() {

    // Quitar selección
    document.querySelector(".pieza.seleccionada")
        ?.classList.remove("seleccionada");

    // Limpiar estados de la cámara
    camara.classList.remove(
        "volviendo",
        "con-informacion",
        "completada",
        "listo",
        "montaje-activo",
        "modo-distorsion",
        "distorsion-lista"
    );

    // Limpiar modos de pantalla
    pantalla.classList.remove(
        "modo-borrar",
        "modo-montaje"
    );

    // Limpiar fotomontaje
    montaje.classList.remove("oculto");
    montaje.style.pointerEvents = "none";
    montaje.replaceChildren();
    montajeResultado.classList.remove("visible");

    // Quitar el modo de bibliografía
    document.body.classList.remove("modo-libro");

    // Volver al museo principal
    document.body.classList.remove(
        "pieza-elegida",
        "volviendo"
    );

    regresando = false;
}


// Detectar cuando termina la animación de la cámara
camara.addEventListener("animationend", (evento) => {

    if (evento.target !== camara) return;
    if (evento.animationName !== "camara-sale") return;

    finalizarRegreso();
});


// Detectar cuando termina la animación del libro
libro.addEventListener("animationend", (evento) => {

    if (evento.target !== libro) return;
    if (evento.animationName !== "libro-sale") return;

    finalizarRegreso();
});