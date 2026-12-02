import SwiftUI

// MARK: - User guide (localized)

struct GuideSection: Identifiable {
    let id = UUID()
    let icon: String
    let title: String
    let intro: String?
    let items: [String]
}

struct GuideShortcut: Identifiable {
    let id = UUID()
    let keys: String
    let text: String
}

func guideSections(_ lang: AppLanguage) -> [GuideSection] {
    switch lang {
    case .en:
        return [
            GuideSection(icon: "sparkles", title: "Overview",
                         intro: "False alarm analyzer sorts the videos of an event report by event type, lets you rate every video as true or false alarm and calculates the false alarm rate.",
                         items: ["Typical workflow – the numbered buttons next to the title follow it: ① Analyze ZIP File → ② Alarm Validation → ③ Report. On the right, the globe button changes the language and ? opens this guide."]),
            GuideSection(icon: "doc.zipper", title: "1. Analyze a ZIP file",
                         intro: nil,
                         items: ["Click ① “Analyze ZIP File…” in the header (or ⌘O).",
                                 "First choose the report format at the top: “Cascade” (index.html and MP4 videos in the ZIP) or “FLUX” (report/index.html and AVI videos – they are converted to MP4 without quality loss so that they can be played). If the wrong format is selected, the app tells you.",
                                 "Step 1: choose the event report ZIP file.",
                                 "Step 2 (optional): choose a destination folder. By default “sorted_videos” is created next to the ZIP file.",
                                 "Click “Start Sorting”. A progress bar appears while the videos are copied.",
                                 "Each event type gets its own folder with the subfolders “true alarm” and “false alarm”. The event start time is set as the file date, and the camera of each video is stored for the report.",
                                 "When done, the window closes and the explorer opens the result. An existing “sorted_videos” folder is moved to the Trash."]),
            GuideSection(icon: "folder", title: "2. Explorer",
                         intro: nil,
                         items: ["Click a video to play it, click a folder to expand it.",
                                 "⌘-click adds single files to the selection, ⇧-click selects a range.",
                                 "Sort by name or date with the ⇅ button. ↑ goes to the parent folder, ↻ refreshes, the folder button chooses another folder.",
                                 "Drag files onto a folder to move them; a selection is moved as a whole.",
                                 "Right-click for more actions: play, mark, show in Finder, open as explorer root."]),
            GuideSection(icon: "checkmark.seal", title: "3. Rating videos",
                         intro: "When you click an event type folder (e.g. Stopped_Vehicle), the tiles “True alarm” and “False alarm” appear next to the explorer.",
                         items: ["Drag videos into a tile – or right-click → “Mark as True Alarm / False Alarm”.",
                                 "Fastest way: press T (true alarm) or F (false alarm). The video is moved and the next unrated video starts automatically. S skips a video.",
                                 "Alarm validation (② “Alarm Validation” in the header or ⌘R) plays all unrated videos one after another and shows the progress.",
                                 "Made a mistake? ⌘Z undoes the last move or rating.",
                                 "The folder names “true alarm” / “false alarm” are always English, in every app language."]),
            GuideSection(icon: "play.rectangle", title: "4. Video player",
                         intro: nil,
                         items: ["Drop an MP4 file from the Finder or the explorer onto the player.",
                                 "Below the video: ±5 seconds, frame by frame, playback speed (0.25× – 4×) and loop.",
                                 "The orange label shows the event type (and the rating folder) of the current video."]),
            GuideSection(icon: "tablecells", title: "5. Report",
                         intro: "Open with ③ “Report…” in the header or ⌘E.",
                         items: ["“By Event Type”: true, false and unrated videos per event type with false alarm share and false alarm rate.",
                                 "“By Camera”: the same per camera, sorted by false alarms – shows which cameras cause the most false alarms.",
                                 "False alarm rate = false alarms ÷ (number of cameras × days). Per camera: false alarms ÷ days.",
                                 "Number of cameras and days are prefilled from the event report and can be changed. Important: only cameras with events are counted – enter the real number of cameras of the installation.",
                                 "“Export to Excel…” creates an .xlsx with the sheets “Report” and “Cameras”. The values are formulas, so changing cameras (B4) or days (B5) recalculates everything.",
                                 "“Export PDF…” creates a PDF with tables and charts. The check box “Include false alarms per camera in export” decides whether the camera table is added to the PDF and as a separate Excel sheet."]),
            GuideSection(icon: "target", title: "6. Evaluation against target values",
                         intro: "The report compares the measured false alarm rate of each event type with the target value of the specification.",
                         items: ["Set up the installation at the top of the report: left camera type (AI / xml2), sensor (visual / thermal) and installation (tunnel / outdoor); right camera name (shown in Excel and PDF), number of cameras and days.",
                                 "The target values are preset depending on this setup (tables “Traffic incident detection inside tunnels / outdoors”). xml2 currently uses the AI values.",
                                 "“Edit Targets…” lets you change every value; an empty field means “no target”. Changed values are shown in orange and can be reset.",
                                 "Each event type is marked ✅ OK or ❌ Exceeded (with factor, e.g. 2.3×). The overall evaluation shows how many event types are within target.",
                                 "Level of Service 3 and 4 are evaluated as queue. Fallen objects (visual): with active classification enter 0.01 (tunnel) / 0.15 (outdoor).",
                                 "As long as videos are unrated, the evaluation is marked as preliminary.",
                                 "The setup is saved with each report folder and is also included in the Excel and PDF export."]),
            GuideSection(icon: "lifepreserver", title: "Tips & troubleshooting",
                         intro: nil,
                         items: ["No camera data in the report? Analyze the ZIP file again – older sorted folders do not contain the camera information.",
                                 "Show the log via the ⋯ button in the “Analyze ZIP File” window or View → Show Log.",
                                 "If something goes wrong: Help → Open Debug Logs and send the newest log file.",
                                 "Change the language under View → Language or with the globe button in the header."]),
        ]
    case .de:
        return [
            GuideSection(icon: "sparkles", title: "Überblick",
                         intro: "False alarm analyzer sortiert die Videos eines Ereignisberichts nach Ereignistyp, lässt Sie jedes Video als True alarm oder False alarm bewerten und berechnet die Fehlalarmrate.",
                         items: ["Typischer Ablauf – die nummerierten Buttons neben dem Titel folgen ihm: ① ZIP-Datei auswerten → ② Alarmvalidierung → ③ Auswertung. Rechts ändert der Globus-Button die Sprache, ? öffnet diese Anleitung."]),
            GuideSection(icon: "doc.zipper", title: "1. ZIP-Datei auswerten",
                         intro: nil,
                         items: ["Klicken Sie im Kopfbereich auf ① „ZIP-Datei auswerten…“ (oder ⌘O).",
                                 "Wählen Sie oben zuerst das Berichtsformat: „Cascade“ (index.html und MP4-Videos in der ZIP) oder „FLUX“ (report/index.html und AVI-Videos – diese werden ohne Qualitätsverlust in MP4 umgewandelt, damit sie abspielbar sind). Bei falscher Auswahl weist die App darauf hin.",
                                 "Schritt 1: ZIP-Datei des Ereignisberichts auswählen.",
                                 "Schritt 2 (optional): Zielordner wählen. Standardmäßig wird „sorted_videos“ neben der ZIP-Datei angelegt.",
                                 "Klicken Sie auf „Sortierung starten“. Während die Videos kopiert werden, erscheint eine Fortschrittsanzeige.",
                                 "Jeder Ereignistyp bekommt einen eigenen Ordner mit den Unterordnern „true alarm“ und „false alarm“. Die Startzeit des Ereignisses wird als Dateidatum gesetzt, die Kamera jedes Videos wird für die Auswertung gespeichert.",
                                 "Danach schließt sich das Fenster und der Explorer zeigt das Ergebnis. Ein vorhandener Ordner „sorted_videos“ wird in den Papierkorb verschoben."]),
            GuideSection(icon: "folder", title: "2. Explorer",
                         intro: nil,
                         items: ["Klick auf ein Video spielt es ab, Klick auf einen Ordner klappt ihn auf.",
                                 "⌘-Klick nimmt einzelne Dateien zur Auswahl hinzu, ⇧-Klick wählt einen Bereich aus.",
                                 "Mit ⇅ nach Name oder Datum sortieren. ↑ wechselt in den übergeordneten Ordner, ↻ aktualisiert, das Ordner-Symbol wählt einen anderen Ordner.",
                                 "Dateien auf einen Ordner ziehen, um sie zu verschieben – eine Auswahl wird komplett verschoben.",
                                 "Rechtsklick für weitere Aktionen: abspielen, markieren, im Finder zeigen, als Explorer-Ordner öffnen."]),
            GuideSection(icon: "checkmark.seal", title: "3. Videos bewerten",
                         intro: "Wenn Sie einen Ereignistyp-Ordner anklicken (z. B. Stopped_Vehicle), erscheinen neben dem Explorer die Kacheln „True alarm“ und „False alarm“.",
                         items: ["Videos in eine Kachel ziehen – oder Rechtsklick → „Als True alarm / False alarm markieren“.",
                                 "Am schnellsten: Taste T (True alarm) oder F (False alarm). Das Video wird verschoben und das nächste unbewertete Video startet automatisch. S überspringt ein Video.",
                                 "Die Alarmvalidierung (② „Alarmvalidierung“ im Kopfbereich oder ⌘R) spielt alle unbewerteten Videos nacheinander ab und zeigt den Fortschritt.",
                                 "Vertan? ⌘Z macht das letzte Verschieben bzw. die letzte Bewertung rückgängig.",
                                 "Die Ordnernamen „true alarm“ / „false alarm“ sind in jeder App-Sprache englisch."]),
            GuideSection(icon: "play.rectangle", title: "4. Videoplayer",
                         intro: nil,
                         items: ["Eine MP4-Datei aus dem Finder oder dem Explorer auf den Player ziehen.",
                                 "Unter dem Video: ±5 Sekunden, Bild für Bild, Geschwindigkeit (0,25× – 4×) und Wiederholen.",
                                 "Das orange Etikett zeigt den Ereignistyp (und den Bewertungsordner) des aktuellen Videos."]),
            GuideSection(icon: "tablecells", title: "5. Auswertung",
                         intro: "Öffnen über ③ „Auswertung…“ im Kopfbereich oder ⌘E.",
                         items: ["„Nach Ereignistyp“: True, False und unbewertete Videos pro Ereignistyp mit Fehlalarm-Anteil und Fehlalarmrate.",
                                 "„Nach Kamera“: dasselbe pro Kamera, sortiert nach Fehlalarmen – zeigt, welche Kameras die meisten Fehlalarme erzeugen.",
                                 "Fehlalarmrate = Fehlalarme ÷ (Anzahl Kameras × Tage). Pro Kamera: Fehlalarme ÷ Tage.",
                                 "Anzahl Kameras und Tage werden aus dem Ereignisbericht vorausgefüllt und können geändert werden. Wichtig: Gezählt werden nur Kameras mit Ereignissen – tragen Sie die tatsächliche Kameraanzahl der Anlage ein.",
                                 "„Als Excel exportieren…“ erstellt eine .xlsx mit den Blättern „Report“ und „Cameras“. Die Werte sind Formeln – ändern Sie Kameras (B4) oder Tage (B5), wird alles neu berechnet.",
                                 "„PDF exportieren…“ erstellt ein PDF mit Tabellen und Diagrammen. Mit dem Häkchen „Fehlalarme pro Kamera in den Export aufnehmen“ legen Sie fest, ob die Kamera-Tabelle im PDF und als eigenes Excel-Blatt enthalten ist."]),
            GuideSection(icon: "target", title: "6. Bewertung gegen Sollwerte",
                         intro: "Die Auswertung vergleicht die gemessene Fehlalarmrate jedes Ereignistyps mit dem Sollwert der Spezifikation.",
                         items: ["Richten Sie oben im Auswertungsfenster die Anlage ein: links Kameratyp (AI / xml2), Sensor (visuell / thermisch) und Einsatzort (Tunnel / außerhalb); rechts Kameraname (erscheint in Excel und PDF), Anzahl Kameras und Tage.",
                                 "Die Sollwerte sind je nach Einstellung vorbelegt (Tabellen „Traffic incident detection inside tunnels / outdoors“). xml2 verwendet vorerst die AI-Werte.",
                                 "Über „Sollwerte bearbeiten…“ können Sie jeden Wert ändern; ein leeres Feld bedeutet „kein Sollwert“. Geänderte Werte erscheinen orange und lassen sich zurücksetzen.",
                                 "Jeder Ereignistyp wird mit ✅ OK oder ❌ Überschritten (mit Faktor, z. B. 2,3×) bewertet. Die Gesamtbewertung zeigt, wie viele Ereignistypen im Soll liegen.",
                                 "Level of Service 3 und 4 werden als Stau bewertet. Verlorene Gegenstände (visuell): mit aktiver Klassifizierung 0,01 (Tunnel) / 0,15 (außerhalb) eintragen.",
                                 "Solange Videos unbewertet sind, ist die Bewertung als vorläufig markiert.",
                                 "Die Einstellungen werden mit jedem Report-Ordner gespeichert und erscheinen auch im Excel- und PDF-Export."]),
            GuideSection(icon: "lifepreserver", title: "Tipps & Fehlerbehebung",
                         intro: nil,
                         items: ["Keine Kameradaten in der Auswertung? Werten Sie die ZIP-Datei erneut aus – ältere sortierte Ordner enthalten die Kamera-Infos nicht.",
                                 "Das Protokoll zeigen Sie über den ⋯-Button im Fenster „ZIP-Datei auswerten“ oder Darstellung → Protokoll anzeigen.",
                                 "Wenn etwas nicht funktioniert: Hilfe → Debug-Logs öffnen und die neueste Log-Datei senden.",
                                 "Die Sprache ändern Sie unter Darstellung → Sprache oder mit dem Globus-Button im Kopfbereich."]),
        ]
    case .fr:
        return [
            GuideSection(icon: "sparkles", title: "Présentation",
                         intro: "False alarm analyzer trie les vidéos d’un rapport d’événements par type d’événement, vous permet d’évaluer chaque vidéo comme vraie ou fausse alarme et calcule le taux de fausses alarmes.",
                         items: ["Déroulement type – les boutons numérotés à côté du titre le suivent : ① Analyser un fichier ZIP → ② Validation des alarmes → ③ Rapport. À droite, le bouton globe change la langue et ? ouvre ce guide."]),
            GuideSection(icon: "doc.zipper", title: "1. Analyser un fichier ZIP",
                         intro: nil,
                         items: ["Cliquez sur ① « Analyser un fichier ZIP… » dans l’en-tête (ou ⌘O).",
                                 "Choisissez d’abord le format du rapport en haut : « Cascade » (index.html et vidéos MP4 dans le ZIP) ou « FLUX » (report/index.html et vidéos AVI – converties en MP4 sans perte de qualité pour pouvoir être lues). En cas de mauvais choix, l’app vous le signale.",
                                 "Étape 1 : choisissez le fichier ZIP du rapport d’événements.",
                                 "Étape 2 (facultatif) : choisissez un dossier de destination. Par défaut, « sorted_videos » est créé à côté du fichier ZIP.",
                                 "Cliquez sur « Lancer le tri ». Une barre de progression s’affiche pendant la copie des vidéos.",
                                 "Chaque type d’événement reçoit son propre dossier avec les sous-dossiers « true alarm » et « false alarm ». L’heure de début de l’événement devient la date du fichier et la caméra de chaque vidéo est enregistrée pour le rapport.",
                                 "À la fin, la fenêtre se ferme et l’explorateur affiche le résultat. Un dossier « sorted_videos » existant est placé dans la corbeille."]),
            GuideSection(icon: "folder", title: "2. Explorateur",
                         intro: nil,
                         items: ["Cliquez sur une vidéo pour la lire, sur un dossier pour le déplier.",
                                 "⌘-clic ajoute des fichiers à la sélection, ⇧-clic sélectionne une plage.",
                                 "Triez par nom ou par date avec le bouton ⇅. ↑ ouvre le dossier parent, ↻ actualise, le bouton dossier permet d’en choisir un autre.",
                                 "Faites glisser des fichiers sur un dossier pour les déplacer ; une sélection est déplacée en entier.",
                                 "Clic droit pour d’autres actions : lire, marquer, afficher dans le Finder, ouvrir comme racine."]),
            GuideSection(icon: "checkmark.seal", title: "3. Évaluer les vidéos",
                         intro: "Lorsque vous cliquez sur un dossier de type d’événement (p. ex. Stopped_Vehicle), les vignettes « Vraie alarme » et « Fausse alarme » apparaissent à côté de l’explorateur.",
                         items: ["Faites glisser des vidéos dans une vignette – ou clic droit → « Marquer comme vraie / fausse alarme ».",
                                 "Le plus rapide : touche T (vraie alarme) ou F (fausse alarme). La vidéo est déplacée et la vidéo non évaluée suivante démarre automatiquement. S passe une vidéo.",
                                 "La validation des alarmes (② « Validation des alarmes » dans l’en-tête ou ⌘R) lit toutes les vidéos non évaluées à la suite et affiche la progression.",
                                 "Une erreur ? ⌘Z annule le dernier déplacement ou la dernière évaluation.",
                                 "Les noms de dossiers « true alarm » / « false alarm » restent en anglais, quelle que soit la langue de l’app."]),
            GuideSection(icon: "play.rectangle", title: "4. Lecteur vidéo",
                         intro: nil,
                         items: ["Déposez un fichier MP4 depuis le Finder ou l’explorateur sur le lecteur.",
                                 "Sous la vidéo : ±5 secondes, image par image, vitesse (0,25× – 4×) et lecture en boucle.",
                                 "L’étiquette orange indique le type d’événement (et le dossier d’évaluation) de la vidéo en cours."]),
            GuideSection(icon: "tablecells", title: "5. Rapport",
                         intro: "Ouvrez-le avec ③ « Rapport… » dans l’en-tête ou ⌘E.",
                         items: ["« Par type d’événement » : vidéos vraies, fausses et non évaluées par type, avec part et taux de fausses alarmes.",
                                 "« Par caméra » : la même chose par caméra, triée par fausses alarmes – montre quelles caméras génèrent le plus de fausses alarmes.",
                                 "Taux de fausses alarmes = fausses alarmes ÷ (nombre de caméras × jours). Par caméra : fausses alarmes ÷ jours.",
                                 "Le nombre de caméras et de jours est prérempli à partir du rapport et peut être modifié. Important : seules les caméras ayant des événements sont comptées – saisissez le nombre réel de caméras de l’installation.",
                                 "« Exporter vers Excel… » crée un fichier .xlsx avec les feuilles « Report » et « Cameras ». Les valeurs sont des formules : modifier les caméras (B4) ou les jours (B5) recalcule tout.",
                                 "« Exporter en PDF… » crée un PDF avec tableaux et graphiques. La case « Inclure les fausses alarmes par caméra dans l’export » détermine si le tableau des caméras figure dans le PDF et comme feuille Excel séparée."]),
            GuideSection(icon: "target", title: "6. Évaluation par rapport aux objectifs",
                         intro: "Le rapport compare le taux de fausses alarmes mesuré de chaque type d’événement à l’objectif de la spécification.",
                         items: ["Configurez l’installation en haut du rapport : à gauche le type de caméra (AI / xml2), le capteur (visible / thermique) et l’installation (tunnel / extérieur) ; à droite le nom de la caméra (affiché dans Excel et PDF), le nombre de caméras et de jours.",
                                 "Les objectifs sont préremplis selon cette configuration (tableaux « Traffic incident detection inside tunnels / outdoors »). xml2 utilise pour l’instant les valeurs AI.",
                                 "« Modifier les objectifs… » permet de changer chaque valeur ; un champ vide signifie « pas d’objectif ». Les valeurs modifiées s’affichent en orange et peuvent être rétablies.",
                                 "Chaque type d’événement est marqué ✅ OK ou ❌ Dépassé (avec facteur, p. ex. 2,3×). L’évaluation globale indique combien de types respectent l’objectif.",
                                 "Les niveaux de service 3 et 4 sont évalués comme file d’attente. Objets tombés (visible) : avec classification active, saisissez 0,01 (tunnel) / 0,15 (extérieur).",
                                 "Tant que des vidéos ne sont pas évaluées, l’évaluation est marquée comme provisoire.",
                                 "La configuration est enregistrée avec chaque dossier de rapport et figure dans les exports Excel et PDF."]),
            GuideSection(icon: "lifepreserver", title: "Conseils et dépannage",
                         intro: nil,
                         items: ["Pas de données caméra dans le rapport ? Analysez à nouveau le fichier ZIP – les anciens dossiers triés ne contiennent pas ces informations.",
                                 "Affichez le journal via le bouton ⋯ de la fenêtre « Analyser un fichier ZIP » ou Présentation → Afficher le journal.",
                                 "En cas de problème : Aide → Ouvrir les journaux de débogage et envoyez le fichier le plus récent.",
                                 "Changez de langue via Présentation → Langue ou avec le bouton globe dans l’en-tête."]),
        ]
    }
}

func guideShortcuts(_ lang: AppLanguage) -> (title: String, list: [GuideShortcut]) {
    let t: (String, [String])
    switch lang {
    case .en:
        t = ("Keyboard shortcuts", ["Analyze ZIP file", "Report", "Start / stop alarm validation", "Undo",
                                    "Mark as true alarm / false alarm", "Skip video", "Play / pause",
                                    "Previous / next video", "Collapse / expand folder", "Previous / next frame",
                                    "−5 s / +5 s", "Show log", "User guide"])
    case .de:
        t = ("Tastenkürzel", ["ZIP-Datei auswerten", "Auswertung", "Alarmvalidierung starten / beenden", "Rückgängig",
                              "Als True alarm / False alarm markieren", "Video überspringen", "Abspielen / Pause",
                              "Vorheriges / nächstes Video", "Ordner zuklappen / aufklappen", "Vorheriges / nächstes Bild",
                              "−5 s / +5 s", "Protokoll anzeigen", "Benutzeranleitung"])
    case .fr:
        t = ("Raccourcis clavier", ["Analyser un fichier ZIP", "Rapport", "Démarrer / arrêter la validation des alarmes", "Annuler",
                                    "Marquer comme vraie / fausse alarme", "Passer la vidéo", "Lecture / pause",
                                    "Vidéo précédente / suivante", "Replier / déplier le dossier", "Image précédente / suivante",
                                    "−5 s / +5 s", "Afficher le journal", "Guide d’utilisation"])
    }
    let keys = ["⌘O", "⌘E", "⌘R", "⌘Z", "T / F", "S", "Space", "↑ / ↓", "← / →", ", / .", "J / L", "⇧⌘L", "⌘?"]
    return (t.0, zip(keys, t.1).map { GuideShortcut(keys: $0, text: $1) })
}

struct GuideSheet: View {
    @ObservedObject var app: AppState

    var body: some View {
        let sections = guideSections(app.language)
        let shortcuts = guideShortcuts(app.language)
        return VStack(alignment: .leading, spacing: 0) {
            HStack {
                Image(systemName: "book.fill")
                    .font(.title2)
                    .foregroundStyle(accent)
                Text(tr("False alarm analyzer Guide"))
                    .font(.title2.weight(.bold))
                Spacer()
                Picker("", selection: $app.language) {
                    ForEach(AppLanguage.allCases) { Text($0.name).tag($0) }
                }
                .labelsHidden()
                .fixedSize()
                Button(tr("Close")) { app.showGuide = false }
                    .keyboardShortcut(.cancelAction)
            }
            .padding(22)

            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(sections) { section in
                        Card {
                            VStack(alignment: .leading, spacing: 8) {
                                Label(section.title, systemImage: section.icon)
                                    .font(.headline)
                                    .foregroundStyle(accent)
                                if let intro = section.intro {
                                    Text(intro)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                                ForEach(section.items, id: \.self) { item in
                                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                                        Text("•").foregroundStyle(.secondary)
                                        Text(item).fixedSize(horizontal: false, vertical: true)
                                    }
                                }
                            }
                        }
                    }
                    Card {
                        VStack(alignment: .leading, spacing: 8) {
                            Label(shortcuts.title, systemImage: "keyboard")
                                .font(.headline)
                                .foregroundStyle(accent)
                            Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 6) {
                                ForEach(shortcuts.list) { s in
                                    GridRow {
                                        Text(s.keys)
                                            .font(.callout.weight(.semibold).monospaced())
                                            .padding(.horizontal, 7)
                                            .padding(.vertical, 2)
                                            .background(RoundedRectangle(cornerRadius: 5).fill(Color(red: 0.95, green: 0.95, blue: 0.97)))
                                            .overlay(RoundedRectangle(cornerRadius: 5).stroke(Color.black.opacity(0.12)))
                                        Text(s.text)
                                    }
                                }
                            }
                        }
                    }
                }
                .padding(.horizontal, 22)
                .padding(.bottom, 22)
            }
        }
        .frame(width: 720, height: 760)
        .background(Color(red: 0.95, green: 0.96, blue: 0.98))
        .preferredColorScheme(.light)
    }
}
