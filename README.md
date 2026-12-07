# Simulador de movimiento

Aplicación web interactiva para explorar y comparar el movimiento bidimensional de un cuerpo. No requiere instalar dependencias.

**Abrir simulador:** https://dayapat01.github.io/simulador-movimiento-/

## Cómo usarlo

Abre `index.html` en un navegador moderno o sirve la carpeta con cualquier servidor web estático. Cambia la masa, las velocidades iniciales horizontal y vertical, las aceleraciones, la fuerza vertical, la gravedad, el área frontal o la altura inicial. El tiempo se calcula automáticamente hasta que el cuerpo llega al suelo. Usa **Iniciar** para ver la trayectoria 2D, alterna entre las gráficas de altura, posición horizontal y velocidad de cada eje, y guarda escenarios para compararlos.

## Modelo físico

El eje vertical es positivo hacia arriba. La resistencia cuadrática del aire actúa en sentido opuesto a la velocidad en ambos ejes:

```text
aₓ = aₓ,adicional - (ρ · Cd · A / 2m) · |v| · vₓ
aᵧ = aᵧ,adicional + Fᵧ / m - g - (ρ · Cd · A / 2m) · |v| · vᵧ
```

Aquí `|v| = √(vₓ² + vᵧ²)`. La densidad del aire (ρ) se supone 1,225 kg/m³ y el coeficiente de arrastre (Cd) 0,47. El área frontal se puede ajustar; la masa debe ser mayor que cero. La simulación busca el impacto hasta 60 segundos. Se pueden guardar hasta cinco escenarios para compararlos con el escenario actual.
