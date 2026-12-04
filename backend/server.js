const express = require('express');
const cors = require('cors');
require('dotenv').config();

const trafficRoutes = require('./routes/trafficRoutes');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/traffic', trafficRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`ASS Backend API running on http://localhost:${PORT}`);
});
