// ==========================================
// INTERFAZ DEL SITIO (menu.js)
// Menú en celulares, enlace activo, animaciones de aparición
// y aviso cuando el sitio se abre sin servidor.
// Va separado de script.js para que funcione aunque el visor 3D falle.
// ==========================================
(function () {
  const raiz = document.documentElement;
  const cabecera = document.getElementById('cabecera');
  const boton = document.querySelector('.menu-boton');
  const menu = document.getElementById('menu-principal');
  const enlaces = document.querySelectorAll('.menu__enlace');

  // 0. AVISO SI SE ABRE EL ARCHIVO CON DOBLE CLIC (file://)
  // El visor 3D necesita un servidor: Live Server en VS Code o GitHub Pages.
  if (location.protocol === 'file:') {
    const estado = document.querySelector('[data-visor-estado]');
    if (estado) {
      estado.textContent = 'Para ver el modelo 3D abre el sitio con Live Server o desde GitHub Pages.';
      estado.dataset.tipo = 'error';
    }
  }

  // 1. MENÚ EN CELULARES
  function abrirMenu(abrir) {
    boton.setAttribute('aria-expanded', String(abrir));
    menu.classList.toggle('menu--abierto', abrir);
  }

  if (boton && menu) {
    boton.addEventListener('click', () => {
      abrirMenu(boton.getAttribute('aria-expanded') !== 'true');
    });

    enlaces.forEach((enlace) => {
      enlace.addEventListener('click', () => abrirMenu(false));
    });

    document.addEventListener('keydown', (evento) => {
      if (evento.key === 'Escape' && menu.classList.contains('menu--abierto')) {
        abrirMenu(false);
        boton.focus();
      }
    });
  }

  // 2. LÍNEA BAJO LA CABECERA AL HACER SCROLL
  function revisarScroll() {
    cabecera.classList.toggle('cabecera--scroll', window.scrollY > 8);
  }
  revisarScroll();
  window.addEventListener('scroll', revisarScroll, { passive: true });

  // En navegadores muy antiguos no se aplican los efectos siguientes
  if (!('IntersectionObserver' in window)) return;

  // 3. ENLACE DEL MENÚ ACTIVO SEGÚN LA SECCIÓN QUE SE ESTÁ VIENDO
  const secciones = Array.from(enlaces)
    .map((enlace) => document.querySelector(enlace.getAttribute('href')))
    .filter(Boolean);

  const observadorSecciones = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (!entrada.isIntersecting) return;
      enlaces.forEach((enlace) => {
        enlace.classList.toggle('activo', enlace.getAttribute('href') === '#' + entrada.target.id);
      });
    });
  }, { rootMargin: '-45% 0px -50% 0px' });

  secciones.forEach((seccion) => observadorSecciones.observe(seccion));

  // 4. ANIMACIONES DE APARICIÓN AL HACER SCROLL
  // La clase se agrega aquí: si este archivo no carga, todo se ve igual (sin animación).
  raiz.classList.add('revelar-activo');

  const observadorRevelar = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (!entrada.isIntersecting) return;
      entrada.target.classList.add('visible');
      observadorRevelar.unobserve(entrada.target);
    });
  }, { rootMargin: '0px 0px -10% 0px' });

  document.querySelectorAll('.revelar').forEach((elemento) => observadorRevelar.observe(elemento));
})();
