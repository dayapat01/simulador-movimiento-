# Simulador de movimiento

Aplicación web interactiva para explorar y comparar el movimiento vertical de un cuerpo. No requiere instalar dependencias.

**Abrir simulador:** https://dayapat01.github.io/simulador-movimiento-/

## Cómo usarlo

Abre `index.html` en un navegador moderno o sirve la carpeta con cualquier servidor web estático. Cambia la masa, la velocidad inicial, la aceleración adicional, la fuerza, la gravedad, el área frontal o la altura inicial para actualizar la simulación y los resultados. El tiempo se calcula automáticamente hasta que el cuerpo llega al suelo. Usa **Iniciar** para ver la animación, alterna entre las gráficas de posición y velocidad y guarda escenarios para compararlos.

## Modelo físico

El eje vertical es positivo hacia arriba. Se usa una aproximación de resistencia cuadrática del aire para una esfera:

```text
a_neta = a + F / m - g - (ρ · Cd · A / 2m) · v · |v|
```

La densidad del aire (ρ) se supone 1,225 kg/m³ y el coeficiente de arrastre (Cd) 0,47. El área frontal se puede ajustar; la masa debe ser mayor que cero. La simulación busca el impacto hasta 60 segundos. Se pueden guardar hasta cinco escenarios para compararlos con el escenario actual.
