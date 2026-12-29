# Activar "Jugando AntraxCraft" en Discord (Rich Presence)

La función viene apagada hasta que le pongas el ID de una aplicación de Discord. Se hace una sola vez:

1. Entra a https://discord.com/developers/applications con tu cuenta de Discord y pulsa **New Application**.
2. Ponle de nombre **AntraxCraft**. Ese nombre es el que verán todos: "Jugando a AntraxCraft".
3. En la página **General Information** copia el **Application ID** (un número largo).
4. (Opcional, para que salga tu logo) Menú **Rich Presence → Art Assets → Add Image(s)**: sube tu logo cuadrado
   (mínimo 512×512) y ponle de nombre exacto **logo**. Sin este paso funciona igual, solo que sin imagen.
5. En el proyecto, abre `src\main\presence.ts` y pega el ID entre las comillas de esta línea:
   `export const DISCORD_APP_ID = '';`
6. Publica una versión nueva. Cuando un jugador tenga Discord abierto y entre a jugar, su perfil dirá
   "Jugando a AntraxCraft" con el tiempo transcurrido y un botón **Unirse al Discord**.

Notas:
- Los botones los ven los demás, no el propio jugador (así funciona Discord). Para probarlo, mira tu perfil desde otra cuenta.
- Si Discord no está abierto, no pasa nada: el launcher simplemente no muestra nada.
- Cada jugador puede desactivarlo en Ajustes → "Mostrar en Discord". Esa opción solo aparece si hay un ID configurado.
- Solo se muestra que está jugando AntraxCraft y la versión de Minecraft. No se envía su nombre ni ningún dato de su cuenta.
