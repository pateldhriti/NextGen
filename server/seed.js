const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { Admin } = require('./models');
require('dotenv').config();

const seedAdmin = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/nextgen-hr');
        console.log('Connected to MongoDB for seeding...');

        const existing = await Admin.findOne({ email: 'admin@nexus.ai' });
        if (existing) {
            console.log('Admin already exists.');
            process.exit(0);
        }

        const hashedPassword = await bcrypt.hash('admin123', 10);
        const admin = new Admin({
            email: 'admin@nexus.ai',
            password: hashedPassword,
            name: 'Nexus Chief Admin'
        });

        await admin.save();
        console.log('Admin seeded successfully!');
        console.log('Email: admin@nexus.ai');
        console.log('Password: admin123');
        process.exit(0);
    } catch (err) {
        console.error('Seeding failed:', err);
        process.exit(1);
    }
};

seedAdmin();
