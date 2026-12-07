# Simulador de movimiento

Aplicación web interactiva para explorar y comparar el movimiento vertical de un cuerpo. No requiere instalar dependencias.

## Cómo usarlo

Abre `index.html` en un navegador moderno o sirve la carpeta con cualquier servidor web estático. Cambia la masa, la velocidad inicial, la aceleración adicional, la fuerza, la gravedad o la altura inicial para actualizar la simulación y los resultados. El tiempo se calcula automáticamente hasta que el cuerpo llega al suelo. Usa **Iniciar** para ver la animación, alterna entre las gráficas de posición y velocidad y guarda escenarios para compararlos.

## Modelo físico

El eje vertical es positivo hacia arriba. La aceleración neta y las ecuaciones usadas son:

```text
a_neta = a + F / m - g
h(t)   = h₀ + v₀ · t + ½ · a_neta · t²
v(t)   = v₀ + a_neta · t
```

La masa debe ser mayor que cero y la altura inicial debe permitir un cálculo válido. Se pueden guardar hasta cinco escenarios para compararlos con el escenario actual.
