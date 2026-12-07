# Simulador de movimiento

Aplicación web interactiva para explorar y comparar el movimiento bidimensional de un cuerpo. No requiere instalar dependencias.

**Abrir simulador:** https://dayapat01.github.io/simulador-movimiento-/

## Cómo usarlo

Abre `index.html` en un navegador moderno o sirve la carpeta con cualquier servidor web estático. Selecciona **Movimiento horizontal** o **Caída libre**: son modos separados, no se combinan en una parábola. Ajusta la masa, la velocidad y aceleración del eje seleccionado, la fuerza vertical, la gravedad, el área frontal o la altura inicial. La vista horizontal dura 5 segundos; la caída libre termina al tocar el suelo. Usa **Iniciar** para ver la animación y guarda escenarios para compararlos.

## Modelo físico

Los modos se calculan de forma independiente, con resistencia cuadrática del aire opuesta al movimiento:

```text
Horizontal: aₓ = aₓ,adicional - (ρ · Cd · A / 2m) · vₓ · |vₓ|
Caída libre: aᵧ = aᵧ,adicional + Fᵧ / m - g - (ρ · Cd · A / 2m) · vᵧ · |vᵧ|
```

El eje vertical es positivo hacia arriba. La densidad del aire (ρ) se supone 1,225 kg/m³ y el coeficiente de arrastre (Cd) 0,47. El área frontal se puede ajustar; la masa debe ser mayor que cero. La caída libre busca el impacto hasta 60 segundos. Se pueden guardar hasta cinco escenarios para compararlos con el escenario actual.
