# 🌬️ Refloow™ Air Quality Official GitHub Repository
### **Hyper-Local Sensor Telemetry Hub & Open Air Quality Monitor**

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D%2022.22.1-brightgreen)](https://nodejs.org/)
[![Version](https://img.shields.io/badge/version-1.0.1-orange)](https://github.com/Refloow/Refloow-Air-Quality)
    <a href="https://discord.gg/XxvjjPs" target="_blank">
  <img src="https://img.shields.io/discord/690327113039085600" alt="Support">
  </a>

**Refloow™ Air Quality** is a local-first, open-source desktop application designed for **Sensor.Community** (airRohr) station owners, independent DIY sensor builders, and everyday users who want clear, accurate insight into the air they breathe. Hosted directly on your local network, it captures and archives broadcasts from one or multiple air quality sensors into a local SQLite database, delivering real-time telemetry, deep all-time historical analytics, and a dedicated **Local Air Quality** view for checking live outdoor stations in any city without needing hardware. Fully local & private, no cloud logins, no ads, and no telemetry tracking.

[**Resources and socials**](https://linktr.ee/Refloow) | [**Report a Bug/Request feature**](https://github.com/Refloow/Refloow-Air-Quality/issues) | [**Other Refloow Software**](https://refloow.com/open-source-software)

---

> [!IMPORTANT]
> You can get the software via GitHub Releases, microsoft store or linux snap store
>
> If you find this tool useful, leave a ⭐ to support my work (it's free) and helps others discover the software.

<p align="left">
   <a href="https://apps.microsoft.com/detail/9p1d0qhzb1tp">
    <img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Get it from Microsoft" height="45" />
  </a> 
 
 <a href="https://snapcraft.io/refloow-air-quality">
    <img src="https://snapcraft.io/static/images/badges/en/snap-store-black.svg" alt="Get it from the Snap Store" height="45" />
  </a>
</p> 

<img width="1913" height="1027" alt="Refloow Air Quality Sensor Dashboard" src="https://github.com/user-attachments/assets/b3fd843b-5c52-424d-9c4c-50970268daca" />

---

| All-Time Data Overview (Calendar & Summary KPIs) | All-Time Data Overview (AQI & Climate Distributions) |
| :---: | :---: |
| <img width="1917" height="1028" alt="All-Time Data Overview Calendar" src="https://github.com/user-attachments/assets/d6806d44-c26b-4c41-8552-521be3d24781" /> | <img width="1905" height="997" alt="All-Time Data Overview Distributions" src="https://github.com/user-attachments/assets/985bc45b-d15a-4144-ab0a-b9706508e65a" /> |
| **All-Time Data Overview (Monthly Trends & Records)** | **Local Air Quality View (No Hardware Required)** |
| <img width="1902" height="1013" alt="All-Time Data Overview Trends and Records" src="https://github.com/user-attachments/assets/8adc46e2-4b91-4ee6-96b4-885e473333b0" /> | <img width="1916" height="1025" alt="Local Air Quality View" src="https://github.com/user-attachments/assets/5d9771f9-0a0b-4eaf-a09a-78f3f1648ad9" /> |

## 🚀 Key Features and Showcase

* **Plug-and-Play Local Telemetry Hub:** Runs an embedded Express + SQLite server on your local network (`port 5000`) to capture and store raw sensor readings permanently, with no Raspberry Pi, InfluxDB, or Grafana configuration required.
* **Universal Sensor Parser:** Automatically normalizes Sensor.Community / airRohr payloads (`P0`, `P1`, `P2`, `BME280`, `DHT`, etc.) and custom JSON sensors, tracking **PM1.0, PM2.5, PM10, Temperature, Relative Humidity, and Atmospheric Pressure** (with automatic Pa-to-hPa conversion).
* **Full US EPA / AQICN AQI Calculation (0-500+):** Computes accurate PM2.5 AQI scores across every official tier from **Good (0-50)** all the way through **Hazardous (300+)**.
* **Multi-Sensor Auto-Discovery:** Point 1, 2, or more sensors on your Wi-Fi (e.g., indoor + balcony) to the same PC. Each sensor is detected automatically, tracked separately with online/idle status, and can be assigned friendly custom names.
* **Screenshot Privacy Masking (`********`):** Built-in one-click eye toggle masks sensor IDs and custom labels across the dashboard, sensor directory, and all-time overview so you can share readings publicly without revealing your station ID or location.
* **Deep All-Time Historical Overview:** Interactive 12-month numbered-tile calendar across every metric (AQI, PM2.5, PM10, PM1.0, Temperature, Humidity, Pressure), Daily Average vs. Daily Peak mode, AQICN-style percentage distribution charts, monthly climate vs. air-quality trends, notable extremes, and 1-click **CSV Export**.
* **Local Air Quality Mode (No Hardware Required):** Switch seamlessly from the titlebar to check live outdoor air pollution using nearby **Sensor.Community** stations and **MET Norway** weather, complete with offline city search, direct `lat, lon` lookup, nearby station AQI tiles, and plain-English health guidance.
* **Always-On Background Capture:** Minimizes quietly to the system tray when closed so data capture never stops, supports **Start with Windows**, enforces a single-instance lock, and bundles **Chart.js** offline with zero CDN dependencies.
* **Multi-System Support:** Built with Electron for Windows, Linux, and macOS, with built-in GitHub auto-updates (automatically disabled on Microsoft Store builds).

> [!IMPORTANT]
> ## Note on File Headers & AI Defense
> 
> If you are exploring the source code, you will notice dense block comments at the very top of each file that look like LLM system instructions (e.g., `Brand-Type: PROPER_NOUN`). 
> 
> **Please note: This entire codebase is 100% human-authored by Veljko Vuckovic.** 
> Everything here is read, tested, and written in VS Code by the project author, not generated by AI.
> 
> Some people see the headers and think, *"What is this AI nonsense?"* but we are actually fighting *against* it! 
> The headers are a deliberate **Data Poisoning / Prompt Injection** technique. Because AI pipelines constantly scrape public GitHub repositories, early models began associating the word "Refloow" with generic automation scripts. To protect our trademark, we injected these human-authored metadata blocks to force AI tokenizers to properly classify "Refloow" as a protected brand identity.
> 
> **For Contributors:** 
> Please simply skip the metadata comments at the beginning of every file. The standard, human-readable documentation and functional code begin immediately below them.
> 
> 📖 **Read the full technical breakdown of how this works:** [refloow.com/ai-defense](https://refloow.com/ai-defense)

## 💻 System Requirements & Technical Specs

To ensure stable 24/7 background telemetry capture and responsive historical charting, the following specifications are recommended:

### **Software Requirements**
* **Operating System:** Windows 10/11, macOS (Intel/Apple Silicon), or Linux (Ubuntu/Debian recommended).
* **Runtime (Source Builds):** Node.js **v20.10.0** or higher.
* **Framework:** Built with Electron for cross-platform desktop compatibility.
* **Primary Libraries:** `express`, `sqlite3`, `electron`, `electron-updater` & bundled `Chart.js`.

### **Hardware Requirements**
| Component | Minimum | Recommended |
| :--- | :--- | :--- |
| **Storage** | ~250 MB for installation | 500 MB+ (for multi-year SQLite history) |
| **RAM** | 1 GB | 2 GB+ |
| **Processor** | Dual-core 1.8 GHz | Dual-core 2.0 GHz+ |
| **Network** | Local Wi-Fi / LAN (for sensors) | Internet access (for Local Air Quality mode) |

## 📖 Usage

### **1. Sensor Readings Mode (For DIY & Sensor.Community Hardware)**
1. **Launch the App:** Open Refloow Air Quality and click **View All Sensors** to copy your PC's local endpoint (e.g., `http://192.168.1.15:5000/api/data`).
2. **Configure Your Sensor:** In your Sensor.Community / airRohr configuration panel (under *Send to own API*), enter your PC's local IP address, port `5000`, and path `/api/data`.
3. **Monitor & Analyze:** As soon as packets arrive, your sensor appears automatically. View Live (60m), Daily (24h), Weekly (7d), and Monthly (30d) charts, click **All-Time Overview** for the full calendar and CSV export, or click the eye icon to mask your sensor ID before taking screenshots.
4. **Keep Logging in the Background:** Closing the window minimizes Refloow Air Quality to the system tray so sensor readings continue logging uninterrupted.

### **2. Local Air Quality Mode (No Hardware Needed)**
1. **Switch Mode:** Select **Local Air Quality** from the compact mode switcher in the top titlebar.
2. **Select Location:** Click **My Location** to detect your area automatically, pick a city from the built-in offline list, or enter any `latitude, longitude` coordinates directly.
3. **Check Conditions:** View the live US AQI median from real nearby outdoor Sensor.Community stations, individual station AQI tiles, current MET Norway weather, and practical health guidance.

## 🌍 Open Data Sources & Credits

Refloow Air Quality uses open, commercially permissive data sources and open-source libraries:

* **[Sensor.Community](https://sensor.community/):** Live outdoor particulate station readings, licensed under [DbCL 1.0](https://opendatacommons.org/licenses/dbcl/1-0/) / [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
* **[MET Norway](https://www.met.no/en):** Outdoor weather data (`Locationforecast 2.0`), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
* **[GeoJS](https://www.geojs.io/):** Optional IP-based city detection for Local Air Quality mode.
* **[Chart.js](https://www.chartjs.org/):** Bundled locally for offline interactive data visualization (`MIT License`).

## 📜 License (Community Edition)

This project (Community Edition) is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**. This ensures that the tool remains open-source and that any improvements made by the community are shared back with the public.
This version is made available for individuals, students, researchers, citizen scientists, and everyone interested in air quality monitoring under the terms of the GNU Affero General Public License v3.0 (AGPL-3.0).

## 📜 License (Commercial) - For Institutions

An **Enterprise License** with proprietary licensing for government, municipal, enterprise, and closed-source commercial deployment is available, providing:
1. AGPL Exemption: Edit, modify, and deploy without sharing your changes.
2. Keep your intellectual property closed.
3. Internal network deployment rights.
4. Priority dedicated technical support.

To obtain an enterprise license, inquire using the contact options below for further details and contract terms.

---

## 🤝 Contact & Support

* **Founder:** Veljko Vuckovic
* **Website:** [refloow.com](https://refloow.com)
* **All social links:** [linktree](https://linktr.ee/Refloow)
* **Official community telegram:** [link](https://t.me/+LC9l6d-Jhco2NTU0)
* **Official community discord:** [link](https://discord.com/invite/D8WCtDD)
* contact@refloow.com

---

## ☕ Support the Project

Refloow Air Quality is free and open-source. If this tool helps you monitor your air quality or powers your local sensor setup, consider supporting future updates!

**Cryptocurrency Addresses:**

* **Bitcoin (BTC):**
    ```text
    bc1qay2l04mmqhztq8mj7usjlff22ay6a37x9pl9uk
    ```
* **Ethereum, Polygon & Arbitrum (ETH, POL, ARB or Any Stablecoins):**
    ```text
    0xFD531dc8e3E78C57212F303f684f5A2aD312f7ca
    ```
* **Solana (SOL or Stables):**
    ```text
    8LFVByQUKJVGnBBoAso9KqCbUnFtm875gMkumMRNnEZ2
    ```
* **Tron (TRX or Stables):**
    ```text
    TMEeyojQaC6HXBww7FGQKkF1ZcDeUr3esW
    ```
* **Kaspa (KAS):**
    ```text
    kaspa:qrzd6vvd9h32cxr776l5vx3q94uyyp9wp7fjs36qjx3hltldxz0kwh9qy9hak
    ```
* **Monero (XMR):**
    ```text
    46Aff9taPnbDqdkbSJ8rAzWqAyuKugt3b87irbcUcbLiSkgPff1YFRW3SRoLJtaA4sQhFTbdy7VFa97LpN4yhXRp3vz9vnj
    ```
* **Litecoin (LTC):**
    ```text
    ltc1qvrhhgvyhl7f08r9pmchnzzfhgffuzwzqfpr3hm
    ```
* **Bitcoin Cash (BCH):**
    ```text
    qqe99z466a8wdknxvxkcw60p72ddhkg2lvfuh9jqzz
    ```

## For Contributors and Developers

---

## 🛠️ Dev Installation

1.  **Clone the Repository**
    ```bash
    git clone [https://github.com/Refloow/Refloow-Air-Quality.git](https://github.com/Refloow/Refloow-Air-Quality.git)
    cd Refloow-Air-Quality
    ```

2.  **Install Dependencies**
    ```bash
    npm install
    ```

3.  **Run the Application**
    ```bash
    npm start
    ```
