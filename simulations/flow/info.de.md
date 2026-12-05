Ein Windkanal im Computer: Von links strömt Luft herein und muss um die Hindernisse herum. Die Farben zeigen, wie stark sich die Luft dreht: **rot** im Uhrzeigersinn, **blau** dagegen. Die kleinen **Rauchteilchen** schwimmen mit der Strömung, wie Rauch im echten Windkanal. Zeichne mit Maus oder Finger eigene Hindernisse in den Wind, auch während die Strömung läuft.

## Was du ausprobieren kannst

- **Kármánsche Wirbelstraße**: Hinter dem Zylinder lösen sich nach ein paar Sekunden abwechselnd oben und unten Wirbel ab. Im Diagramm schwankt der **Auftrieb** im Takt der Wirbel hin und her.
- **Zylinder: laminar**: Die Luft ist hier sehr zäh und strömt ruhig und gleichmäßig um den Zylinder. Stell die **Darstellung** auf **Rauchfäden**: Die Fäden bleiben schön geordnet.
- **Viskosität runter**: Je „dünnflüssiger“ die Luft, desto wilder wird es. Bei der **Platte** entstehen große, kräftige Wirbel.
- **Tragflügel**: Der schräg angestellte Flügel lenkt die Luft nach unten. Dafür drückt die Luft ihn nach oben: Das ist der **Auftrieb**, der Flugzeuge in der Luft hält. In der Darstellung **Druck** siehst du: Über dem Flügel ist der Druck niedriger (blau) als darunter.
- **Selbst zeichnen**: Wähle **Leerer Kanal** und baue dein eigenes Hindernis. Mit der rechten Maustaste oder dem **Radiergummi** entfernst du Wände wieder. Schaffst du eine Form mit möglichst kurzem blauen Pfeil?
- **Enger heißt schneller**: Zeichne den Kanal fast zu. In der Lücke wird die Luft viel schneller, genau wie Wasser aus einem Gartenschlauch, dessen Ende du zusammendrückst. Schau es dir mit der Darstellung **Geschwindigkeit** an.

## Kräfte auf das Hindernis

Die Luft drückt auf das Hindernis. Die beiden Pfeile zeigen, wie stark:

- Der **blaue Pfeil** ist der **Luftwiderstand**. Er drückt das Hindernis in Windrichtung und bremst zum Beispiel ein fahrendes Auto.
- Der **orange Pfeil** ist der **Auftrieb**. Er wirkt quer zum Wind, beim Tragflügel nach oben.

Dreh mal den Wind hoch: Bei doppelter Windgeschwindigkeit wird der Luftwiderstand fast viermal so groß. Deshalb braucht ein Auto auf der Autobahn so viel mehr Sprit als in der Stadt, und deshalb geben sich Ingenieure so viel Mühe mit windschnittigen Formen.

## Die Reynolds-Zahl

Ob eine Strömung ruhig (**laminar**) oder chaotisch (**turbulent**) ist, entscheidet vor allem eine einzige Zahl, die **Reynolds-Zahl**:

$$
\mathrm{Re} = \frac{u \cdot L}{\nu}
$$

Dabei ist $u$ die Geschwindigkeit der Strömung, $L$ die Größe des Hindernisses und $\nu$ die **Viskosität**, also wie zäh das Fluid ist. Honig hat eine hohe Viskosität, Luft eine sehr niedrige.

Die Reynolds-Zahl vergleicht zwei Effekte: Die Trägheit will das Fluid geradeaus weiterbewegen und schaukelt kleine Störungen auf. Die Viskosität bremst und glättet sie wieder. Ungefähr gilt für einen Zylinder:

- $\mathrm{Re} < 40$: laminar, hinter dem Zylinder bilden sich zwei ruhige Wirbel.
- $40 < \mathrm{Re} < 200$: die Kármánsche Wirbelstraße.
- noch größer: Die Wirbel zerfallen in immer kleinere Wirbel, die Strömung wird turbulent.

Ein Auto auf der Autobahn erreicht übrigens $\mathrm{Re} \approx 10^7$. Echte Strömungen um uns herum sind fast immer turbulent. Das Geniale: Ein kleines Modell im Windkanal verhält sich wie das große Original, wenn die Reynolds-Zahl gleich ist.

## Wie der Computer das rechnet

Statt die komplizierten Strömungsgleichungen (Navier-Stokes) direkt zu lösen, benutzen wir die **Lattice-Boltzmann-Methode**. Der Kanal ist in kleine Zellen aufgeteilt. In jeder Zelle sitzen gedachte „Teilchenpakete“, die sich in 9 Richtungen bewegen können: geradeaus, schräg oder gar nicht. In jedem Zeitschritt passieren zwei Dinge:

1. **Strömen**: Jedes Paket hüpft eine Zelle weiter in seine Richtung. Trifft es auf eine Wand, prallt es zurück.
2. **Stoßen**: In jeder Zelle gleichen sich die Pakete ein Stück weit aneinander an. Wie schnell das geht, bestimmt die Viskosität.

Aus diesen einfachen Regeln entstehen Druck, Reibung und Wirbel ganz von selbst. Weil jede Zelle nur ihre Nachbarn kennt, lässt sich die Methode hervorragend auf Grafikkarten und Supercomputern parallel rechnen.

Wirbel, die kleiner als eine Zelle sind, kann das Gitter nicht darstellen. Damit sie die Rechnung nicht stören, gibt der Computer dort, wo die Strömung stark geschert wird, ein wenig zusätzliche Reibung dazu. So ein **Turbulenzmodell** (hier das Smagorinsky-Modell) steckt auch in den Programmen, mit denen Ingenieure echte Strömungen berechnen.

## Und im Studium?

Strömungssimulation (**Computational Fluid Dynamics**, kurz CFD) ist einer der großen Bereiche der Simulationstechnik. Damit werden Autos windschnittiger, Flugzeuge sparsamer und Brücken sicherer: Die Tacoma-Narrows-Brücke in den USA stürzte 1940 ein, auch weil Wirbel sie in Schwingung versetzten. Auch Wetter, Klima und der Blutfluss in Adern werden so berechnet, lange bevor jemand einen echten Windkanal baut. Im Studium lernst du die Strömungsmechanik dahinter und die numerischen Verfahren, mit denen man sie auf dem Computer löst.
