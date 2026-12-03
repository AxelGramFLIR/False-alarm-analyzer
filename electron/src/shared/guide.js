/* User guide content (EN / DE / FR) – shared by the renderer. Generated from the Swift app's Guide.swift.
   Platform tokens ({MOD}, {FM}, …) are replaced at runtime so that macOS and Windows show the right keys and terms. */
(function (root) {
  const SECTIONS = {
  "en": [
    {
      "icon": "sparkles",
      "title": "Overview",
      "intro": "False alarm analyzer sorts the videos of an event report by event type, lets you rate every video as true or false alarm and calculates the false alarm rate.",
      "items": [
        "Typical workflow: “Analyze ZIP File…” at the top of the explorer → rate the videos with the buttons below the video → “Report…” in the header. On the right of the header: language (globe), settings (gear) and this guide (?)."
      ]
    },
    {
      "icon": "doc.zipper",
      "title": "1. Analyze a ZIP file",
      "intro": null,
      "items": [
        "Click “Analyze ZIP File…” at the top of the explorer (or {MOD}O).",
        "First choose the report format at the top: “Cascade” (index.html and MP4 videos in the ZIP) or “FLUX” (report/index.html and AVI videos – they are converted to MP4 without quality loss so that they can be played). If the wrong format is selected, the app tells you.",
        "Step 1: choose the event report ZIP file.",
        "Step 2 (optional): choose a destination folder. By default “sorted_videos” is created next to the ZIP file.",
        "Click “Start Sorting”. A progress bar appears while the videos are copied.",
        "Each event type gets its own folder with the subfolders “true alarm” and “false alarm”. The event start time is set as the file date, and the camera of each video is stored for the report.",
        "When done, the window closes and the explorer opens the result. An existing “sorted_videos” folder is moved to the {TRASH}."
      ]
    },
    {
      "icon": "folder",
      "title": "2. Explorer",
      "intro": null,
      "items": [
        "Click a video to play it, click a folder to expand it.",
        "{MODK}-click adds single files to the selection, {SHIFTK}-click selects a range.",
        "Sort by name or date with the ⇅ button. ↑ goes to the parent folder, ↻ refreshes, the folder button chooses another folder.",
        "Drag files onto a folder to move them; a selection is moved as a whole.",
        "Right-click for more actions: play, mark, show in {FM}, open as explorer root."
      ]
    },
    {
      "icon": "checkmark.seal",
      "title": "3. Rating videos",
      "intro": "When you click an event type folder (e.g. Stopped_Vehicle), the tiles “True alarm” and “False alarm” appear next to the explorer.",
      "items": [
        "Drag videos into a tile – or right-click → “Mark as True Alarm / False Alarm”.",
        "Below the video are the buttons “True alarm”, “False alarm” and “Skip” together with the progress (e.g. “51 of 77 rated”). Fastest way: the keys T (true) and F (false) – the video is moved and the next unrated video starts automatically; S skips.",
        "Nothing selected yet? “Next unrated video” (or S) starts with the first unrated video. The keys can be changed in the settings (gear).",
        "Made a mistake? {MOD}Z undoes the last move or rating.",
        "Bad weather (rain, snow, fog …)? Press W or “Bad weather” below the video – the video gets a cloud icon. Press again to remove the mark. The mark stays when the video is rated or moved.",
        "Comment: below the video you can enter “Cause” and “Action” for each video (saved automatically, suggestions from earlier entries). Commented videos show a speech bubble icon; the comment stays with the video when it is rated or moved.",
        "The folder names “true alarm” / “false alarm” are always English, in every app language."
      ]
    },
    {
      "icon": "play.rectangle",
      "title": "4. Video player",
      "intro": null,
      "items": [
        "Drop an MP4 file from {FM} or the explorer onto the player.",
        "Below the video: ±5 seconds, frame by frame, playback speed (0.25× – 4×) and loop.",
        "The orange label shows the event type (and the rating folder) of the current video."
      ]
    },
    {
      "icon": "tablecells",
      "title": "5. Report",
      "intro": "Open with “Report…” in the header or {MOD}E.",
      "items": [
        "“By Event Type”: true, false and unrated videos per event type with false alarm share and false alarm rate.",
        "“By Camera”: the same per camera, sorted by false alarms – shows which cameras cause the most false alarms.",
        "False alarm rate = false alarms ÷ (number of cameras × days). Per camera: false alarms ÷ days.",
        "Number of cameras and days are prefilled from the event report and can be changed. Important: only cameras with events are counted – enter the real number of cameras of the installation.",
        "“Export to Excel…” creates an .xlsx with the sheets “Report” and “Cameras”. The values are formulas, so changing cameras (B4) or days (B5) recalculates everything.",
        "“Include videos with bad weather in the calculation”: without the check mark, all videos marked as bad weather are left out of every number, rate and evaluation (also in Excel and PDF).",
        "“Export PDF…” creates a PDF with tables and charts. The check box “Include false alarms per camera in export” decides whether the camera table is added to the PDF and as a separate Excel sheet.",
        "“PDF Preview” shows the PDF exactly as it will be exported – without saving it. From the preview you can also print or download it.",
        "Tab “Comments” lists all videos with cause / action. They are always included in the Excel export (sheet “Comments”); the check boxes “Comments in PDF: Cause / Action” control the columns in the PDF (both off = no comment list)."
      ]
    },
    {
      "icon": "target",
      "title": "6. Evaluation against target values",
      "intro": "The report compares the measured false alarm rate of each event type with the target value of the specification.",
      "items": [
        "Set up the installation at the top of the report: left camera type (AI / xml2), sensor (visual / thermal) and installation (tunnel / outdoor); right camera name (shown in Excel and PDF), number of cameras and days.",
        "The target values are preset depending on this setup (tables “Traffic incident detection inside tunnels / outdoors”). xml2 currently uses the AI values.",
        "“Edit Targets…” lets you change every value; an empty field means “no target”. Changed values are shown in orange and can be reset.",
        "Each event type is marked ✅ OK or ❌ Exceeded (with factor, e.g. 2.3×). The overall evaluation shows how many event types are within target.",
        "Level of Service 3 and 4 are evaluated as queue. Fallen objects (visual): with active classification enter 0.01 (tunnel) / 0.15 (outdoor).",
        "As long as videos are unrated, the evaluation is marked as preliminary.",
        "The setup is saved with each report folder and is also included in the Excel and PDF export."
      ]
    },
    {
      "icon": "lifepreserver",
      "title": "Tips & troubleshooting",
      "intro": null,
      "items": [
        "No camera data in the report? Analyze the ZIP file again – older sorted folders do not contain the camera information.",
        "Show the log via the ⋯ button in the “Analyze ZIP File” window or {VIEW} → Show Log.",
        "If something goes wrong: {HELP} → Open Debug Logs and send the newest log file.",
        "Change the language under {VIEW} → Language or with the globe button in the header. Keyboard shortcuts can be changed under settings (gear button in the header, {MOD},).",
        "Light or dark mode: Settings → Appearance (System / Light / Dark) or {VIEW} → Appearance. The PDF report is always light."
      ]
    }
  ],
  "de": [
    {
      "icon": "sparkles",
      "title": "Überblick",
      "intro": "False alarm analyzer sortiert die Videos eines Ereignisberichts nach Ereignistyp, lässt Sie jedes Video als True alarm oder False alarm bewerten und berechnet die Fehlalarmrate.",
      "items": [
        "Typischer Ablauf: „ZIP-Datei auswerten…“ oben im Explorer → Videos mit den Buttons unter dem Video bewerten → „Auswertung…“ im Kopfbereich. Rechts im Kopfbereich: Sprache (Globus), Einstellungen (Zahnrad) und diese Anleitung (?)."
      ]
    },
    {
      "icon": "doc.zipper",
      "title": "1. ZIP-Datei auswerten",
      "intro": null,
      "items": [
        "Klicken Sie oben im Explorer auf „ZIP-Datei auswerten…“ (oder {MOD}O).",
        "Wählen Sie oben zuerst das Berichtsformat: „Cascade“ (index.html und MP4-Videos in der ZIP) oder „FLUX“ (report/index.html und AVI-Videos – diese werden ohne Qualitätsverlust in MP4 umgewandelt, damit sie abspielbar sind). Bei falscher Auswahl weist die App darauf hin.",
        "Schritt 1: ZIP-Datei des Ereignisberichts auswählen.",
        "Schritt 2 (optional): Zielordner wählen. Standardmäßig wird „sorted_videos“ neben der ZIP-Datei angelegt.",
        "Klicken Sie auf „Sortierung starten“. Während die Videos kopiert werden, erscheint eine Fortschrittsanzeige.",
        "Jeder Ereignistyp bekommt einen eigenen Ordner mit den Unterordnern „true alarm“ und „false alarm“. Die Startzeit des Ereignisses wird als Dateidatum gesetzt, die Kamera jedes Videos wird für die Auswertung gespeichert.",
        "Danach schließt sich das Fenster und der Explorer zeigt das Ergebnis. Ein vorhandener Ordner „sorted_videos“ wird in den Papierkorb verschoben."
      ]
    },
    {
      "icon": "folder",
      "title": "2. Explorer",
      "intro": null,
      "items": [
        "Klick auf ein Video spielt es ab, Klick auf einen Ordner klappt ihn auf.",
        "{MODK}-Klick nimmt einzelne Dateien zur Auswahl hinzu, {SHIFTK}-Klick wählt einen Bereich aus.",
        "Mit ⇅ nach Name oder Datum sortieren. ↑ wechselt in den übergeordneten Ordner, ↻ aktualisiert, das Ordner-Symbol wählt einen anderen Ordner.",
        "Dateien auf einen Ordner ziehen, um sie zu verschieben – eine Auswahl wird komplett verschoben.",
        "Rechtsklick für weitere Aktionen: abspielen, markieren, im {FM} zeigen, als Explorer-Ordner öffnen."
      ]
    },
    {
      "icon": "checkmark.seal",
      "title": "3. Videos bewerten",
      "intro": "Wenn Sie einen Ereignistyp-Ordner anklicken (z. B. Stopped_Vehicle), erscheinen neben dem Explorer die Kacheln „True alarm“ und „False alarm“.",
      "items": [
        "Videos in eine Kachel ziehen – oder Rechtsklick → „Als True alarm / False alarm markieren“.",
        "Unter dem Video stehen die Buttons „True alarm“, „False alarm“ und „Überspringen“ sowie der Fortschritt (z. B. „51 von 77 bewertet“). Am schnellsten geht es mit den Tasten T (True) und F (False) – das Video wird verschoben und das nächste unbewertete startet automatisch; S überspringt.",
        "Noch nichts ausgewählt? „Nächstes unbewertetes Video“ (oder S) beginnt mit dem ersten unbewerteten Video. Die Tasten lassen sich in den Einstellungen (Zahnrad) ändern.",
        "Vertan? {MOD}Z macht das letzte Verschieben bzw. die letzte Bewertung rückgängig.",
        "Schlechte Wetterverhältnisse (Regen, Schnee, Nebel …)? Taste W oder „Schlechtes Wetter“ unter dem Video – das Video bekommt ein Wolken-Symbol. Erneut drücken entfernt die Markierung. Sie bleibt erhalten, wenn das Video bewertet oder verschoben wird.",
        "Kommentar: Unter dem Video tragen Sie pro Video „Cause“ und „Action“ ein (wird automatisch gespeichert, Vorschläge aus früheren Einträgen). Kommentierte Videos zeigen ein Sprechblasen-Symbol; der Kommentar bleibt beim Bewerten oder Verschieben erhalten.",
        "Die Ordnernamen „true alarm“ / „false alarm“ sind in jeder App-Sprache englisch."
      ]
    },
    {
      "icon": "play.rectangle",
      "title": "4. Videoplayer",
      "intro": null,
      "items": [
        "Eine MP4-Datei aus {FM_DAT} oder dem Explorer auf den Player ziehen.",
        "Unter dem Video: ±5 Sekunden, Bild für Bild, Geschwindigkeit (0,25× – 4×) und Wiederholen.",
        "Das orange Etikett zeigt den Ereignistyp (und den Bewertungsordner) des aktuellen Videos."
      ]
    },
    {
      "icon": "tablecells",
      "title": "5. Auswertung",
      "intro": "Öffnen über „Auswertung…“ im Kopfbereich oder {MOD}E.",
      "items": [
        "„Nach Ereignistyp“: True, False und unbewertete Videos pro Ereignistyp mit Fehlalarm-Anteil und Fehlalarmrate.",
        "„Nach Kamera“: dasselbe pro Kamera, sortiert nach Fehlalarmen – zeigt, welche Kameras die meisten Fehlalarme erzeugen.",
        "Fehlalarmrate = Fehlalarme ÷ (Anzahl Kameras × Tage). Pro Kamera: Fehlalarme ÷ Tage.",
        "Anzahl Kameras und Tage werden aus dem Ereignisbericht vorausgefüllt und können geändert werden. Wichtig: Gezählt werden nur Kameras mit Ereignissen – tragen Sie die tatsächliche Kameraanzahl der Anlage ein.",
        "„Als Excel exportieren…“ erstellt eine .xlsx mit den Blättern „Report“ und „Cameras“. Die Werte sind Formeln – ändern Sie Kameras (B4) oder Tage (B5), wird alles neu berechnet.",
        "„Videos mit schlechtem Wetter in der Berechnung berücksichtigen“: Ohne Häkchen werden alle als schlechtes Wetter markierten Videos bei allen Zahlen, Raten und Bewertungen weggelassen (auch in Excel und PDF).",
        "„PDF exportieren…“ erstellt ein PDF mit Tabellen und Diagrammen. Mit dem Häkchen „Fehlalarme pro Kamera in den Export aufnehmen“ legen Sie fest, ob die Kamera-Tabelle im PDF und als eigenes Excel-Blatt enthalten ist.",
        "„PDF-Vorschau“ zeigt das PDF genau so, wie es exportiert wird – ohne es zu speichern. Aus der Vorschau heraus kann es auch gedruckt oder heruntergeladen werden.",
        "Der Reiter „Kommentare“ listet alle Videos mit Cause / Action. Im Excel-Export sind sie immer enthalten (Blatt „Kommentare“); die Häkchen „Kommentare im PDF: Cause / Action“ steuern die Spalten im PDF (beide aus = keine Kommentarliste)."
      ]
    },
    {
      "icon": "target",
      "title": "6. Bewertung gegen Sollwerte",
      "intro": "Die Auswertung vergleicht die gemessene Fehlalarmrate jedes Ereignistyps mit dem Sollwert der Spezifikation.",
      "items": [
        "Richten Sie oben im Auswertungsfenster die Anlage ein: links Kameratyp (AI / xml2), Sensor (visuell / thermisch) und Einsatzort (Tunnel / außerhalb); rechts Kameraname (erscheint in Excel und PDF), Anzahl Kameras und Tage.",
        "Die Sollwerte sind je nach Einstellung vorbelegt (Tabellen „Traffic incident detection inside tunnels / outdoors“). xml2 verwendet vorerst die AI-Werte.",
        "Über „Sollwerte bearbeiten…“ können Sie jeden Wert ändern; ein leeres Feld bedeutet „kein Sollwert“. Geänderte Werte erscheinen orange und lassen sich zurücksetzen.",
        "Jeder Ereignistyp wird mit ✅ OK oder ❌ Überschritten (mit Faktor, z. B. 2,3×) bewertet. Die Gesamtbewertung zeigt, wie viele Ereignistypen im Soll liegen.",
        "Level of Service 3 und 4 werden als Stau bewertet. Verlorene Gegenstände (visuell): mit aktiver Klassifizierung 0,01 (Tunnel) / 0,15 (außerhalb) eintragen.",
        "Solange Videos unbewertet sind, ist die Bewertung als vorläufig markiert.",
        "Die Einstellungen werden mit jedem Report-Ordner gespeichert und erscheinen auch im Excel- und PDF-Export."
      ]
    },
    {
      "icon": "lifepreserver",
      "title": "Tipps & Fehlerbehebung",
      "intro": null,
      "items": [
        "Keine Kameradaten in der Auswertung? Werten Sie die ZIP-Datei erneut aus – ältere sortierte Ordner enthalten die Kamera-Infos nicht.",
        "Das Protokoll zeigen Sie über den ⋯-Button im Fenster „ZIP-Datei auswerten“ oder {VIEW} → Protokoll anzeigen.",
        "Wenn etwas nicht funktioniert: {HELP} → Debug-Logs öffnen und die neueste Log-Datei senden.",
        "Die Sprache ändern Sie unter {VIEW} → Sprache oder mit dem Globus-Button im Kopfbereich. Tastenkürzel ändern Sie in den Einstellungen (Zahnrad im Kopfbereich, {MOD},).",
        "Heller oder dunkler Modus: Einstellungen → Erscheinungsbild (System / Hell / Dunkel) oder {VIEW} → Erscheinungsbild. Der PDF-Report bleibt immer hell."
      ]
    }
  ],
  "fr": [
    {
      "icon": "sparkles",
      "title": "Présentation",
      "intro": "False alarm analyzer trie les vidéos d’un rapport d’événements par type d’événement, vous permet d’évaluer chaque vidéo comme vraie ou fausse alarme et calcule le taux de fausses alarmes.",
      "items": [
        "Déroulement type : « Analyser un fichier ZIP… » en haut de l’explorateur → évaluer les vidéos avec les boutons sous la vidéo → « Rapport… » dans l’en-tête. À droite de l’en-tête : langue (globe), réglages (roue dentée) et ce guide (?)."
      ]
    },
    {
      "icon": "doc.zipper",
      "title": "1. Analyser un fichier ZIP",
      "intro": null,
      "items": [
        "Cliquez sur « Analyser un fichier ZIP… » en haut de l’explorateur (ou {MOD}O).",
        "Choisissez d’abord le format du rapport en haut : « Cascade » (index.html et vidéos MP4 dans le ZIP) ou « FLUX » (report/index.html et vidéos AVI – converties en MP4 sans perte de qualité pour pouvoir être lues). En cas de mauvais choix, l’app vous le signale.",
        "Étape 1 : choisissez le fichier ZIP du rapport d’événements.",
        "Étape 2 (facultatif) : choisissez un dossier de destination. Par défaut, « sorted_videos » est créé à côté du fichier ZIP.",
        "Cliquez sur « Lancer le tri ». Une barre de progression s’affiche pendant la copie des vidéos.",
        "Chaque type d’événement reçoit son propre dossier avec les sous-dossiers « true alarm » et « false alarm ». L’heure de début de l’événement devient la date du fichier et la caméra de chaque vidéo est enregistrée pour le rapport.",
        "À la fin, la fenêtre se ferme et l’explorateur affiche le résultat. Un dossier « sorted_videos » existant est placé dans la corbeille."
      ]
    },
    {
      "icon": "folder",
      "title": "2. Explorateur",
      "intro": null,
      "items": [
        "Cliquez sur une vidéo pour la lire, sur un dossier pour le déplier.",
        "{MODK}-clic ajoute des fichiers à la sélection, {SHIFTK}-clic sélectionne une plage.",
        "Triez par nom ou par date avec le bouton ⇅. ↑ ouvre le dossier parent, ↻ actualise, le bouton dossier permet d’en choisir un autre.",
        "Faites glisser des fichiers sur un dossier pour les déplacer ; une sélection est déplacée en entier.",
        "Clic droit pour d’autres actions : lire, marquer, afficher dans {FM}, ouvrir comme racine."
      ]
    },
    {
      "icon": "checkmark.seal",
      "title": "3. Évaluer les vidéos",
      "intro": "Lorsque vous cliquez sur un dossier de type d’événement (p. ex. Stopped_Vehicle), les vignettes « Vraie alarme » et « Fausse alarme » apparaissent à côté de l’explorateur.",
      "items": [
        "Faites glisser des vidéos dans une vignette – ou clic droit → « Marquer comme vraie / fausse alarme ».",
        "Sous la vidéo se trouvent les boutons « Vraie alarme », « Fausse alarme » et « Passer » ainsi que la progression (p. ex. « 51 sur 77 évaluées »). Le plus rapide : touches T (vraie) et F (fausse) – la vidéo est déplacée et la suivante non évaluée démarre automatiquement ; S passe.",
        "Rien de sélectionné ? « Vidéo non évaluée suivante » (ou S) commence par la première vidéo non évaluée. Les touches se modifient dans les réglages (roue dentée).",
        "Une erreur ? {MOD}Z annule le dernier déplacement ou la dernière évaluation.",
        "Mauvais temps (pluie, neige, brouillard …) ? Touche W ou « Mauvais temps » sous la vidéo – la vidéo reçoit une icône nuage. Appuyer à nouveau supprime la marque. Elle est conservée lorsque la vidéo est évaluée ou déplacée.",
        "Commentaire : sous la vidéo, saisissez « Cause » et « Action » pour chaque vidéo (enregistré automatiquement, suggestions issues des saisies précédentes). Les vidéos commentées affichent une bulle ; le commentaire suit la vidéo lorsqu’elle est évaluée ou déplacée.",
        "Les noms de dossiers « true alarm » / « false alarm » restent en anglais, quelle que soit la langue de l’app."
      ]
    },
    {
      "icon": "play.rectangle",
      "title": "4. Lecteur vidéo",
      "intro": null,
      "items": [
        "Déposez un fichier MP4 depuis {FM} ou l’explorateur sur le lecteur.",
        "Sous la vidéo : ±5 secondes, image par image, vitesse (0,25× – 4×) et lecture en boucle.",
        "L’étiquette orange indique le type d’événement (et le dossier d’évaluation) de la vidéo en cours."
      ]
    },
    {
      "icon": "tablecells",
      "title": "5. Rapport",
      "intro": "Ouvrez-le avec « Rapport… » dans l’en-tête ou {MOD}E.",
      "items": [
        "« Par type d’événement » : vidéos vraies, fausses et non évaluées par type, avec part et taux de fausses alarmes.",
        "« Par caméra » : la même chose par caméra, triée par fausses alarmes – montre quelles caméras génèrent le plus de fausses alarmes.",
        "Taux de fausses alarmes = fausses alarmes ÷ (nombre de caméras × jours). Par caméra : fausses alarmes ÷ jours.",
        "Le nombre de caméras et de jours est prérempli à partir du rapport et peut être modifié. Important : seules les caméras ayant des événements sont comptées – saisissez le nombre réel de caméras de l’installation.",
        "« Exporter vers Excel… » crée un fichier .xlsx avec les feuilles « Report » et « Cameras ». Les valeurs sont des formules : modifier les caméras (B4) ou les jours (B5) recalcule tout.",
        "« Inclure les vidéos par mauvais temps dans le calcul » : sans la coche, toutes les vidéos marquées mauvais temps sont exclues de tous les chiffres, taux et évaluations (aussi dans Excel et PDF).",
        "« Exporter en PDF… » crée un PDF avec tableaux et graphiques. La case « Inclure les fausses alarmes par caméra dans l’export » détermine si le tableau des caméras figure dans le PDF et comme feuille Excel séparée.",
        "« Aperçu PDF » affiche le PDF exactement tel qu’il sera exporté – sans l’enregistrer. Depuis l’aperçu, il peut aussi être imprimé ou téléchargé.",
        "L’onglet « Commentaires » liste toutes les vidéos avec cause / action. Elles figurent toujours dans l’export Excel (feuille « Commentaires ») ; les cases « Commentaires dans le PDF : Cause / Action » règlent les colonnes du PDF (les deux décochées = pas de liste)."
      ]
    },
    {
      "icon": "target",
      "title": "6. Évaluation par rapport aux objectifs",
      "intro": "Le rapport compare le taux de fausses alarmes mesuré de chaque type d’événement à l’objectif de la spécification.",
      "items": [
        "Configurez l’installation en haut du rapport : à gauche le type de caméra (AI / xml2), le capteur (visible / thermique) et l’installation (tunnel / extérieur) ; à droite le nom de la caméra (affiché dans Excel et PDF), le nombre de caméras et de jours.",
        "Les objectifs sont préremplis selon cette configuration (tableaux « Traffic incident detection inside tunnels / outdoors »). xml2 utilise pour l’instant les valeurs AI.",
        "« Modifier les objectifs… » permet de changer chaque valeur ; un champ vide signifie « pas d’objectif ». Les valeurs modifiées s’affichent en orange et peuvent être rétablies.",
        "Chaque type d’événement est marqué ✅ OK ou ❌ Dépassé (avec facteur, p. ex. 2,3×). L’évaluation globale indique combien de types respectent l’objectif.",
        "Les niveaux de service 3 et 4 sont évalués comme file d’attente. Objets tombés (visible) : avec classification active, saisissez 0,01 (tunnel) / 0,15 (extérieur).",
        "Tant que des vidéos ne sont pas évaluées, l’évaluation est marquée comme provisoire.",
        "La configuration est enregistrée avec chaque dossier de rapport et figure dans les exports Excel et PDF."
      ]
    },
    {
      "icon": "lifepreserver",
      "title": "Conseils et dépannage",
      "intro": null,
      "items": [
        "Pas de données caméra dans le rapport ? Analysez à nouveau le fichier ZIP – les anciens dossiers triés ne contiennent pas ces informations.",
        "Affichez le journal via le bouton ⋯ de la fenêtre « Analyser un fichier ZIP » ou {VIEW} → Afficher le journal.",
        "En cas de problème : {HELP} → Ouvrir les journaux de débogage et envoyez le fichier le plus récent.",
        "Changez de langue via {VIEW} → Langue ou avec le bouton globe dans l’en-tête. Les raccourcis clavier se modifient dans les réglages (roue dentée dans l’en-tête, {MOD},).",
        "Mode clair ou sombre : Réglages → Apparence (Système / Clair / Sombre) ou {VIEW} → Apparence. Le rapport PDF reste toujours clair."
      ]
    }
  ]
};

  const SHORTCUT_TEXTS = {
    en: ['Analyze ZIP file', 'Alarm validation (start / stop)', 'Report', 'Undo', 'Mark as true alarm / false alarm',
         'Skip video', 'Play / pause', 'Previous / next video', 'Collapse / expand folder', 'Previous / next frame',
         '−5 s / +5 s', 'Show log', 'User guide', 'Multiple selection'],
    de: ['ZIP-Datei auswerten', 'Alarmvalidierung starten / beenden', 'Auswertung', 'Rückgängig', 'Als True alarm / False alarm markieren',
         'Video überspringen', 'Abspielen / Pause', 'Vorheriges / nächstes Video', 'Ordner zuklappen / aufklappen', 'Vorheriges / nächstes Bild',
         '−5 s / +5 s', 'Protokoll anzeigen', 'Benutzeranleitung', 'Mehrfachauswahl'],
    fr: ['Analyser un fichier ZIP', 'Validation des alarmes (démarrer / arrêter)', 'Rapport', 'Annuler', 'Marquer comme vraie / fausse alarme',
         'Passer la vidéo', 'Lecture / pause', 'Vidéo précédente / suivante', 'Replier / déplier le dossier', 'Image précédente / suivante',
         '−5 s / +5 s', 'Afficher le journal', 'Guide d’utilisation', 'Sélection multiple'],
  };
  const SHORTCUT_TITLE = { en: 'Keyboard shortcuts', de: 'Tastenkürzel', fr: 'Raccourcis clavier' };

  /** Platform-specific terms used in the guide and in the native menus. */
  function terms(lang, platform) {
    const mac = platform === 'darwin';
    const ctrl = lang === 'de' ? 'Strg' : 'Ctrl';
    const shift = lang === 'de' ? 'Umschalt' : lang === 'fr' ? 'Maj' : 'Shift';
    const T = {
      en: { FM: mac ? 'the Finder' : 'File Explorer', FM_DAT: mac ? 'dem Finder' : 'File Explorer', TRASH: mac ? 'Trash' : 'Recycle Bin',
            VIEW: 'View', HELP: 'Help', FILE: 'File', EDIT: 'Edit', SPACE: 'Space' },
      de: { FM: mac ? 'Finder' : 'Datei-Explorer', FM_DAT: mac ? 'dem Finder' : 'dem Datei-Explorer', TRASH: 'Papierkorb',
            VIEW: mac ? 'Darstellung' : 'Ansicht', HELP: 'Hilfe', FILE: mac ? 'Ablage' : 'Datei', EDIT: 'Bearbeiten', SPACE: 'Leertaste' },
      fr: { FM: mac ? 'le Finder' : 'l’Explorateur de fichiers', FM_DAT: mac ? 'le Finder' : 'l’Explorateur de fichiers', TRASH: 'corbeille',
            VIEW: mac ? 'Présentation' : 'Affichage', HELP: 'Aide', FILE: 'Fichier', EDIT: 'Édition', SPACE: 'Espace' },
    }[lang] || {};
    return Object.assign({
      MOD: mac ? '⌘' : ctrl + '+', MODK: mac ? '⌘' : ctrl, SHIFTK: mac ? '⇧' : shift,
      SHIFTMOD: mac ? '⇧⌘' : ctrl + '+' + shift + '+', GUIDEKEY: mac ? '⌘?' : 'F1',
    }, T);
  }

  function fill(s, t) { return s.replace(/\{([A-Z_]+)\}/g, (m, k) => (k in t ? t[k] : m)); }

  const INSTALL_TIP = {
    darwin: {
      en: 'First start: the app is not notarized by Apple – right-click the app → “Open” once.',
      de: 'Erster Start: Die App ist nicht von Apple notarisiert – einmal Rechtsklick auf die App → „Öffnen“.',
      fr: 'Premier lancement : l’app n’est pas notariée par Apple – clic droit sur l’app → « Ouvrir » une fois.',
    },
    win32: {
      en: 'First start: Windows SmartScreen may warn because the app is not signed – click “More info” → “Run anyway”.',
      de: 'Erster Start: Windows SmartScreen kann warnen, weil die App nicht signiert ist – „Weitere Informationen“ → „Trotzdem ausführen“.',
      fr: 'Premier lancement : Windows SmartScreen peut avertir car l’app n’est pas signée – « Informations complémentaires » → « Exécuter quand même ».',
    },
  };

  function sections(lang, platform) {
    const t = terms(lang, platform);
    const secs = (SECTIONS[lang] || SECTIONS.en).map(s => ({
      icon: s.icon, title: fill(s.title, t), intro: s.intro ? fill(s.intro, t) : null, items: s.items.map(x => fill(x, t)),
    }));
    const tip = (INSTALL_TIP[platform] || INSTALL_TIP.win32)[lang];
    if (tip && secs.length) secs[secs.length - 1].items.push(tip);
    return secs;
  }

  function shortcuts(lang, platform) {
    const t = terms(lang, platform);
    const mac = platform === 'darwin';
    const keys = [t.MOD + 'O', t.MOD + 'R', t.MOD + 'E', t.MOD + 'Z', 'T / F', 'S', t.SPACE, '↑ / ↓', '← / →', ', / .', 'J / L',
                  t.SHIFTMOD + 'L', t.GUIDEKEY, t.MODK + ' / ' + t.SHIFTK + ' + ' + (lang === 'de' ? 'Klick' : lang === 'fr' ? 'clic' : 'click')];
    const texts = SHORTCUT_TEXTS[lang] || SHORTCUT_TEXTS.en;
    return { title: SHORTCUT_TITLE[lang] || SHORTCUT_TITLE.en, list: keys.map((k, i) => ({ keys: k, text: texts[i] })) };
  }

  const api = { sections, shortcuts, terms };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GUIDE = api;
})(typeof window !== 'undefined' ? window : globalThis);
