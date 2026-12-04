export const METHODOLOGY_STEPS = [
  {
    id: "01",
    title: "Camera",
    tag: "INPUT",
    isNovel: false,
    description: "Ingests live RTSP/HTTP video streams directly from existing intersection CCTV/IP cameras without requiring extra roadside sensors."
  },
  {
    id: "02",
    title: "Camera Health Monitor",
    tag: "NOVEL",
    isNovel: true,
    description: "Continuously checks feed reliability—detecting fog, glare, covered lenses, or frozen frames—and triggers historical fallback timing with operator alerts."
  },
  {
    id: "03",
    title: "Video Processing",
    tag: "PREPROCESS",
    isNovel: false,
    description: "Extracts frames in real time using OpenCV, applies resizing, filtering, and Region of Interest (ROI) cropping per approach lane."
  },
  {
    id: "04",
    title: "YOLOv8 Detection",
    tag: "CORE",
    isNovel: false,
    description: "Detects cars, bikes, buses, trucks, ambulances, fire trucks and police vehicles in each frame."
  },
  {
    id: "05",
    title: "Traffic Analysis Engine",
    tag: "ANALYTICS",
    isNovel: false,
    description: "Counts vehicles per direction and computes weighted density scores (car: 1.0, bike: 0.7, bus: 2.0, truck: 2.0) alongside queue length."
  },
  {
    id: "06",
    title: "Emission Pressure Module",
    tag: "NOVEL",
    isNovel: true,
    description: "Multiplies each vehicle class's emission factor by its accumulated wait time so idling heavy polluters receive higher clearance priority."
  },
  {
    id: "07",
    title: "Signal Optimization Engine",
    tag: "DECISION",
    isNovel: false,
    description: "Combines density and emission-pressure scores to allocate green durations within min/max bounds, yellow intervals, and emergency overrides."
  },
  {
    id: "08",
    title: "Signal Controller",
    tag: "ACTUATION",
    isNovel: false,
    description: "Dispatches phase transitions (Green, Yellow, Red) safely to the traffic signal hardware controller in real time."
  },
  {
    id: "09",
    title: "Database & Dashboard",
    tag: "STORAGE & UI",
    isNovel: false,
    description: "Logs vehicle counts, timings, emission metrics, and camera health events to MySQL while streaming live telemetry to the React dashboard."
  }
];

export const LITERATURE_COMPARISON = [
  {
    year: "2016",
    title: "Signal optimization using traffic volume",
    howItWorks: "Measures volume, speed and peak-hour conditions to adjust cycle and green durations.",
    limitations: "Conventional timing methods; sensor costs; limited treatment of vehicle types and environmental impact."
  },
  {
    year: "2025",
    title: "AI-based traffic management for India",
    howItWorks: "Uses LSTM for traffic-flow forecasting and Deep Q-Networks (DQN) for selecting signal timings.",
    limitations: "Requires costly sensor/communication infrastructure; vulnerable to Indian traffic variability and data privacy issues."
  },
  {
    year: "2024",
    title: "AI-based traffic-flow optimization",
    howItWorks: "Applies machine learning and predictive computer vision models tested on city networks like Pittsburgh and Hangzhou.",
    limitations: "Heavily dependent on training data quality; simulation performance often fails to generalize to real-world edge cases."
  },
  {
    year: "2025",
    title: "Deep RL for signal control",
    howItWorks: "Trains DQN and PPO reinforcement learning agents inside SUMO traffic simulators.",
    limitations: "Sim-to-real transfer gap, low explainability, and lacks camera health or emission-pressure awareness."
  },
  {
    year: "2026",
    title: "AI-enabled Digital Twin traffic systems",
    howItWorks: "Integrates AI with cloud/edge Digital Twins and IoT networks for urban mobility planning.",
    limitations: "High implementation cost, heterogeneous integration complexity, and limited real-world validation."
  }
];

export const IMPACT_TABS = {
  Social: "Less time waiting at signals for commuters, and faster passage for ambulances and fire trucks — directly helping save lives in time-critical situations.",
  Economic: "Shorter queues and reduced idling translate directly into lower fuel consumption for commuters, reduced road wear, and zero new roadside sensor hardware costs.",
  Environmental: "Emission-pressure-aware optimization prioritizes heavy, high-polluting buses and trucks during idling, cutting urban carbon and particulate emissions.",
  Reliability: "Self-monitoring camera health detects fog, glare, or frozen frames and switches to safe fallback timing, preventing silent AI failures."
};

export const TECH_STACK = [
  {
    category: "AI / COMPUTER VISION",
    title: "Python · YOLO (Ultralytics) · OpenCV · NumPy",
    desc: "YOLOv8 vehicle and emergency detection, OpenCV video processing, NumPy data handling."
  },
  {
    category: "BACKEND",
    title: "Node.js · Express.js",
    desc: "RESTful services and business logic for video requests, traffic data and signal timing."
  },
  {
    category: "FRONTEND",
    title: "React.js",
    desc: "Real-time dashboard: vehicle count, lane density, signal status and alerts."
  },
  {
    category: "DATABASE",
    title: "MySQL",
    desc: "Traffic data, detections, signal timings and logs for historical analysis and reporting."
  },
  {
    category: "APIS / TESTING",
    title: "REST APIs · Postman",
    desc: "Expose and consume module APIs; validate them with Postman."
  },
  {
    category: "HARDWARE",
    title: "Existing CCTV / traffic cameras",
    desc: "No extra roadside hardware — camera health and emission modules run fully in software."
  }
];

export const TEAM_MEMBERS = [
  { initials: "SB", name: "Sumit Bhati", roll: "2301920100324" },
  { initials: "SC", name: "Sumit Chaubey", roll: "2301920100325" },
  { initials: "Y", name: "Yanshika", roll: "2301920100367" },
  { initials: "SM", name: "Siddhant Mishra", roll: "2301920100313" }
];
