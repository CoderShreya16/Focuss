# 🔷 FocusLens

FocusLens is a privacy-first, local-storage-based Chrome Extension (Manifest V3) designed to help students track study time, automatically classify website categories using the Gemini API, filter out distracting websites, and view a rich analytics dashboard of their focus habits.

---

## 🚀 Key Features

* **Study Zone Monitoring**: Track domain, title, and exact active time spent on every tab session.
* **AI Tab Classification**: Integrates the **Gemini 1.5 Flash API** to classify your browsing history automatically into study subjects or distraction categories.
* **Instant Local Rules Engine**: Pre-classified heuristics for popular study platforms (GitHub, StackOverflow, GeeksforGeeks) and distraction hubs (Instagram, Twitter/X, Reddit) ensure instantaneous results and zero API quota waste.
* **Distraction Warning Overlay**: Injects an elegant warning overlay on distracting pages when Study Zone is active. Includes options to **Close This Tab** or **Continue Anyway**.
* **Rich Analytics Dashboard**: Includes 3 key metric cards and 4 interactive charts powered by **Chart.js**:
  1. **Donut Chart**: Study vs. Distraction time distribution.
  2. **Bar Chart (Subjects)**: Green bars showing study time spent per input subject.
  3. **Bar Chart (Websites)**: Top 8 domains sorted by total duration (color-coded green for study and red for distraction).
  4. **Line Chart (Hourly)**: Daily study timeline mapping activity peaks.
* **Interactive Logs Table**: Sorted list of sessions featuring favicons, page titles, domains, formatted durations (`Xh Ym`), and custom badges.
* **Demo Mode Seeding**: Instantly populate the dashboard with 3 days of realistic computer science student study logs to check metrics and charts.

---

## 🛠️ Technology Stack

* **Platform**: Chrome Extensions Manifest V3
* **Core Languages**: Vanilla HTML, Vanilla CSS, Vanilla JavaScript
* **Visual Data**: [Chart.js (v4.4.0)](https://www.chartjs.org/)
* **AI Engine**: [Google Gemini Developer API](https://ai.google.dev/) (Model: `gemini-1.5-flash`)
* **Typography**: Syne (Headings), Space Mono (Numbers), Inter (Interface)

---

## 📦 Installation & Setup

### 1. Load the Extension in Developer Mode
1. Open Google Chrome.
2. In the URL search bar, navigate to `chrome://extensions/`.
3. Enable **Developer mode** via the toggle switch in the top-right corner.
4. Click the **Load unpacked** button in the top-left.
5. Select the project folder containing `manifest.json`.

### 2. Configure Gemini API Key (Optional)
By default, FocusLens includes a local classification engine that runs without an API key. To enable full AI intelligence:
1. Open `background.js`.
2. Locate the API Key variable on line 2:
   ```javascript
   const GEMINI_API_KEY = "paste-your-key-here";
   ```
3. Replace `"paste-your-key-here"` with your actual [Gemini API Key](https://aistudio.google.com/).

---

## 💻 How to Use

### Toggling Study Mode
1. Click the pinned **FocusLens** extension icon in your Chrome toolbar.
2. Enter the subjects you want to track (separated by commas, e.g., `DSA, OS, Networks`).
3. Click the large toggle button to switch **Study Zone** to **ON ●**.

### Managing Distractions
If you navigate to a distracting site while Study Zone is ON:
* An overlay will freeze the screen.
* Click **Close This Tab** to close the distraction immediately and go back to work.
* Click **Continue Anyway** to temporarily allow browsing on this tab.

### Loading Demo Data
1. Open the dashboard (click the settings gear ⚙️ in the popup, or click the **View Analysis →** button).
2. Click the floating **⚡ Load Demo Data** button in the bottom-right corner.
3. Confirm to populate your dashboard with 3 days of CS student logs!

---

## 📂 Project Structure

```
FocusLens/
├── manifest.json       # MV3 metadata and configuration
├── background.js       # Core monitoring, API caller, script injector
├── popup.html          # Extension dropdown interface
├── popup.js            # Controller for popup toggles and quick stats
├── dashboard.html      # Main options analytics page
├── dashboard.js        # Chart.js initialization, table renderer, data seeder
└── styles.css          # Design variables, reset rules, and hover transitions
```

---

## 🛡️ License

This project is open-source and available under the [MIT License](LICENSE).
