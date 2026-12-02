import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ==========================================
// MODELOS 3D DEL VISOR (.glb)
// Exportados desde Blender (Archivo > Exportar > glTF 2.0, formato .glb)
// y guardados en la carpeta "modelos". El primero es el que se muestra al abrir;
// como hay más de uno, aparecen botones para cambiar entre ellos.
// ==========================================
const MODELOS = [
  { nombre: 'Espada de cristal', ruta: 'modelos/espada.glb' },
  { nombre: 'Arcabuz tallado', ruta: 'modelos/arcabuz.glb' },
];

// Si la persona prefiere menos movimiento, el modelo no gira solo
const REDUCIR_MOVIMIENTO = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function inicializarVisor(containerId, modelos) {
  const container = document.getElementById(containerId);
  if (!container || modelos.length === 0) return;

  // Elementos de apoyo que están junto al visor en el HTML
  const visor = container.closest('.visor') || container.parentElement;
  const estado = visor.querySelector('[data-visor-estado]');
  const selector = visor.querySelector('[data-visor-selector]');

  function mostrarEstado(texto, tipo = '') {
    if (!estado) return;
    estado.textContent = texto;
    estado.dataset.tipo = tipo;
    estado.hidden = !texto;
  }

  // El visor usa el tamaño de su recuadro (en la plantilla era la ventana completa)
  const ancho = () => Math.max(container.clientWidth, 1);
  const alto = () => Math.max(container.clientHeight, 1);

  // 1. ESCENA (Sin color de fondo para mantenerla transparente)
  const scene = new THREE.Scene();

  // 2. CÁMARA
  const camera = new THREE.PerspectiveCamera(45, ancho() / alto(), 0.1, 100);
  camera.position.set(0, 0.35, 1); // dirección inicial; la distancia se ajusta al cargar

  // 3. RENDERIZADOR (Con alpha: true para fondo transparente)
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      precision: 'mediump'
    });
  } catch (error) {
    console.error('WebGL no está disponible:', error);
    mostrarEstado('Tu navegador no puede mostrar el visor 3D.', 'error');
    return;
  }

  renderer.setSize(ancho(), alto(), false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Tono "AgX": el mismo que usa Blender 4 por defecto, así el modelo se parece a los renders
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Modelo 3D interactivo');
  container.appendChild(renderer.domElement);

  // 4. CONTROLES INTERACTIVOS (Mouse y Táctil)
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.rotateSpeed = 0.7;
  controls.enableZoom = false; // la rueda del mouse sigue bajando por la página
  controls.enablePan = false;  // el modelo se mantiene siempre centrado
  controls.autoRotate = !REDUCIR_MOVIMIENTO;
  controls.autoRotateSpeed = 1.5;

  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN
  };

  // En celulares: deslizar en horizontal gira el modelo y en vertical baja por la página
  renderer.domElement.style.touchAction = 'pan-y';

  // El giro automático se pausa mientras el usuario mueve el modelo
  let pausaGiro;
  controls.addEventListener('start', () => {
    clearTimeout(pausaGiro);
    controls.autoRotate = false;
  });
  controls.addEventListener('end', () => {
    if (REDUCIR_MOVIMIENTO) return;
    pausaGiro = setTimeout(() => { controls.autoRotate = true; }, 2500);
  });

  // 5. ILUMINACIÓN
  // Entorno de estudio: da reflejos a los metales (sin él, las piezas metálicas se ven negras)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmremGenerator.dispose();

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambientLight);

  const mainLight = new THREE.DirectionalLight(0xffffff, 1.6);
  mainLight.position.set(4, 6, 4);
  scene.add(mainLight);

  // Luz de contorno: separa el modelo del fondo oscuro
  const rimLight = new THREE.DirectionalLight(0xffffff, 0.9);
  rimLight.position.set(-5, 3, -5);
  scene.add(rimLight);

  // 6. ENCUADRE DE CÁMARA
  // Aleja la cámara lo justo para que el modelo completo quepa en el recuadro,
  // sin importar su tamaño ni si el visor es ancho o alto.
  let radioModelo = 1;

  function encuadrarCamara() {
    // Los botones de abajo tapan una franja del visor: el modelo se encuadra en el
    // espacio libre que queda sobre ellos (setViewOffset sube la imagen esa mitad)
    const franja = selector && !selector.hidden ? alto() - selector.offsetTop + 8 : 0;
    const altoLibre = Math.max(alto() - franja, 1);
    camera.setViewOffset(ancho(), alto(), 0, franja / 2, ancho(), alto());

    const mitadFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const fovVertical = 2 * Math.atan(Math.tan(mitadFov) * (altoLibre / alto()));
    const fovHorizontal = 2 * Math.atan(Math.tan(mitadFov) * camera.aspect);
    const fov = Math.min(fovVertical, fovHorizontal);
    const distancia = (radioModelo / Math.sin(fov / 2)) * 1.08;

    const direccion = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(direccion, distancia);
    camera.near = distancia / 100;
    camera.far = distancia * 100;
    camera.updateProjectionMatrix();
    controls.update();
  }

  // 7. CARGAR Y CENTRAR MODELO
  const loader = new GLTFLoader();
  let modeloActual = null;
  let ultimaCarga = 0;

  // Libera la memoria de la tarjeta de video al cambiar de modelo
  function liberarModelo(modelo) {
    modelo.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry.dispose();
      const materiales = Array.isArray(child.material) ? child.material : [child.material];
      materiales.forEach((material) => {
        Object.values(material).forEach((valor) => {
          if (valor && valor.isTexture) valor.dispose();
        });
        material.dispose();
      });
    });
  }

  function cargarModelo(modelo) {
    const modelPath = modelo.ruta;
    const cargaId = ++ultimaCarga;
    mostrarEstado('Cargando modelo 3D…');

    loader.load(
      modelPath,
      (gltf) => {
        // Si mientras tanto se pidió otro modelo, este se descarta
        if (cargaId !== ultimaCarga) {
          liberarModelo(gltf.scene);
          return;
        }

        if (modeloActual) {
          scene.remove(modeloActual);
          liberarModelo(modeloActual);
        }

        const model = gltf.scene;

        model.traverse((child) => {
          if (child.isMesh) {
            child.matrixAutoUpdate = false;
            child.updateMatrix();
            if (child.material && child.material.map) {
              child.material.map.generateMipmaps = true;
              child.material.map.minFilter = THREE.LinearMipmapLinearFilter;
            }
          }
        });

        scene.add(model);
        modeloActual = model;

        // Centrado automático en el origen (0,0,0) para flotar en el aire
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);

        // Radio de la esfera que envuelve al modelo: sirve para encuadrarlo completo
        radioModelo = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
        controls.target.set(0, 0, 0);
        encuadrarCamara();
        renderer.domElement.setAttribute('aria-label', `Modelo 3D interactivo: ${modelo.nombre}`);
        mostrarEstado('');
      },
      undefined,
      (error) => {
        if (cargaId !== ultimaCarga) return;
        console.error(`Error al cargar el modelo 3D desde "${modelPath}":`, error);
        mostrarEstado('No se pudo cargar el modelo 3D.', 'error');
      }
    );
  }

  // 8. BOTONES PARA CAMBIAR DE MODELO (solo si hay más de uno)
  if (selector && modelos.length > 1) {
    modelos.forEach((modelo, indice) => {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'visor__opcion';
      boton.textContent = modelo.nombre;
      boton.setAttribute('aria-pressed', String(indice === 0));
      boton.addEventListener('click', () => {
        if (boton.getAttribute('aria-pressed') === 'true') return;
        selector.querySelectorAll('.visor__opcion').forEach((otro) => {
          otro.setAttribute('aria-pressed', String(otro === boton));
        });
        cargarModelo(modelo);
      });
      selector.appendChild(boton);
    });
    selector.hidden = false;
  }

  cargarModelo(modelos[0]);

  // LOOP DE RENDERIZADO (solo dibuja mientras el visor está en pantalla)
  function animate() {
    controls.update();
    renderer.render(scene, camera);
  }

  renderer.setAnimationLoop(animate);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entrada]) => {
      renderer.setAnimationLoop(entrada.isIntersecting ? animate : null);
    }).observe(container);
  }

  // REDIMENSIONADO AUTOMÁTICO (cuando cambia el tamaño del recuadro)
  function redimensionar() {
    camera.aspect = ancho() / alto();
    renderer.setSize(ancho(), alto(), false);
    encuadrarCamara();
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(redimensionar).observe(container);
  } else {
    window.addEventListener('resize', redimensionar);
  }
}

// Inicializar el visor
inicializarVisor('viewport-container', MODELOS);
