# Modelo de negocio

Solo paga el socio. Los gimnasios se afilian **gratis**.

| Plan | Precio | Días | Entra a | Fondo para gimnasios (70%) |
|---|---|---|---|---|
| Esencial | $400 al mes | 15 al mes | Gimnasios Bajo | $280 |
| Plus | $800 al mes | 30 al mes | Gimnasios Bajo y Medio/Alto | $560 |

Se cuenta por **día**: un gimnasio por día. El socio registra su entrada y su salida escaneando
el QR de la pantalla. Si sale y vuelve a entrar ese mismo día al mismo gimnasio no gasta otro
día, pero ese reingreso se le paga al gimnasio al **50%** de su precio por visita.

## Pruebas gratis (solo usuarios nuevos)

| Tipo | Dura | Qué incluye |
|---|---|---|
| Visita | 2 días | Entrar a cualquier gimnasio de la red. Gymred paga esas visitas. |
| App | 10 días | Solo usar la app (catálogo, clases, reseñas). No entra a gimnasios. |

De cada membresía, **70%** es el fondo del socio para pagar sus visitas y **30%** es para Gymred.

## Cómo se le paga a cada gimnasio

1. **Precio con tope.** Cada visita vale el precio que pone el dueño, máximo **$40**.
   El gimnasio es Bajo o Medio/Alto (Medio/Alto si tiene peso libre, máquinas y cardio).
2. **El fondo es el límite.** Si las visitas de un socio pasan su fondo, cada visita se
   multiplica por `factor = fondo / total`.
3. **Lo que sobra es de Gymred.** Se cierra el último día del mes y se paga el día 5.

## Ejemplo

| | Ana | Luis |
|---|---|---|
| Plan y fondo | Esencial → $280 | Plus → $560 |
| Visitas | 12 a un gimnasio de $30 | 20 a un gimnasio Medio/Alto de $35 |
| Total | $360 | $700 |
| Factor | 280 / 360 = 0.778 | 560 / 700 = 0.8 |
| Recibe el gimnasio | $280 ($23.33 por visita) | $560 ($28 por visita) |
| Gana Gymred | $120 | $240 |

El cálculo está en `app-api/src/common/tarifas.ts`.
