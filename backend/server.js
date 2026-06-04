const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Ensure uploads and data directories exist
const uploadsDir = path.join(__dirname, 'uploads');
const dataFile = path.join(__dirname, 'resources.json');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);
if (!fs.existsSync(dataFile)) fs.writeFileSync(dataFile, JSON.stringify([]));

// Multer config for file uploads
const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

// Helper: read/write DB
function readDB() {
  return JSON.parse(fs.readFileSync(dataFile, 'utf8'));
}
function writeDB(data) {
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

// GET all resources (with optional filters)
app.get('/api/resources', (req, res) => {
  let data = readDB();
  const { year, subject, type, search } = req.query;
  if (year) data = data.filter(r => r.year === year);
  if (subject) data = data.filter(r => r.subject === subject);
  if (type) data = data.filter(r => r.type === type);
  if (search) {
    const q = search.toLowerCase();
    data = data.filter(r =>
      r.title.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      r.subject.toLowerCase().includes(q)
    );
  }
  data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(data);
});

// GET unique years and subjects
app.get('/api/meta', (req, res) => {
  const data = readDB();
  const years = [...new Set(data.map(r => r.year))].sort();
  const subjects = [...new Set(data.map(r => r.subject))].sort();
  res.json({ years, subjects });
});

// POST new resource (with optional file)
app.post('/api/resources', upload.single('file'), (req, res) => {
  const { title, description, year, subject, type, url, author } = req.body;
  if (!title || !year || !subject || !type) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const resource = {
    id: Date.now().toString(),
    title,
    description: description || '',
    year,
    subject,
    type, // pdf, video, notes, tool
    author: author || 'Anonymous',
    url: url || null,
    file: req.file ? {
      name: req.file.originalname,
      path: `/uploads/${req.file.filename}`,
      size: req.file.size
    } : null,
    likes: 0,
    downloads: 0,
    createdAt: new Date().toISOString()
  };

  const data = readDB();
  data.push(resource);
  writeDB(data);
  res.status(201).json(resource);
});

// PATCH like a resource
app.patch('/api/resources/:id/like', (req, res) => {
  const data = readDB();
  const r = data.find(x => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  r.likes += 1;
  writeDB(data);
  res.json(r);
});

// PATCH increment downloads
app.patch('/api/resources/:id/download', (req, res) => {
  const data = readDB();
  const r = data.find(x => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  r.downloads += 1;
  writeDB(data);
  res.json(r);
});

// DELETE a resource
app.delete('/api/resources/:id', (req, res) => {
  let data = readDB();
  const r = data.find(x => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  // Remove file if exists
  if (r.file) {
    const filePath = path.join(__dirname, r.file.path);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  data = data.filter(x => x.id !== req.params.id);
  writeDB(data);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(` Student Hub API running on http://localhost:${PORT}`);
});