import { firebaseDb } from '../config/firebase.js';

const demoOdRequests = [];

export const createODRequest = async (req, res) => {
  try {
    const { startDate, endDate, reason, paymentProof, appliedScreenshot } = req.body;
    const userId = req.user.uid || req.user.id;
    const userEmail = req.user.email;
    const userName = req.user.name || req.user.displayName || 'Unknown Student';

    if (!startDate || !endDate || !reason) {
      return res.status(400).json({ error: 'Start date, end date, and reason are required' });
    }

    const odRequest = {
      userId,
      userEmail,
      userName,
      startDate,
      endDate,
      reason,
      paymentProof, // Base64 string
      appliedScreenshot, // Base64 string
      status: 'pending',
      rejectionReason: null,
      reportContent: null, // Base64 string for later
      createdAt: new Date()
    };

    try {
      const docRef = await firebaseDb.collection('od_requests').add(odRequest);
      res.status(201).json({
        message: 'OD Request submitted successfully',
        odRequest: { id: docRef.id, ...odRequest }
      });
    } catch (firebaseError) {
      // Demo mode
      const newRequest = { id: `od_${Date.now()}`, ...odRequest };
      demoOdRequests.push(newRequest);
      res.status(201).json({
        message: 'OD Request submitted successfully (demo)',
        odRequest: newRequest
      });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getStudentODRequests = async (req, res) => {
  try {
    const userId = req.user.uid || req.user.id;
    
    try {
      const snapshot = await firebaseDb.collection('od_requests')
        .where('userId', '==', userId)
        .orderBy('createdAt', 'desc')
        .get();
        
      const records = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        // Convert timestamp if needed
        createdAt: doc.data().createdAt?.toDate ? doc.data().createdAt.toDate() : doc.data().createdAt
      }));
      res.json(records);
    } catch (firebaseError) {
      // Demo mode
      const records = demoOdRequests.filter(r => r.userId === userId);
      res.json(records.reverse());
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getAdvisorODRequests = async (req, res) => {
  try {
    const userRole = req.user.role;
    if (!['faculty', 'advisor', 'hod', 'admin'].includes(userRole)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    try {
      // For simplicity, returning all requests. In real app, filter by advisor's students
      const snapshot = await firebaseDb.collection('od_requests')
        .orderBy('createdAt', 'desc')
        .get();
        
      const records = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate ? doc.data().createdAt.toDate() : doc.data().createdAt
      }));
      res.json(records);
    } catch (firebaseError) {
      // Demo mode
      res.json([...demoOdRequests].reverse());
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const updateODStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, rejectionReason } = req.body;
    const userRole = req.user.role;

    if (!['faculty', 'advisor', 'hod', 'admin'].includes(userRole)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    if (!['accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    if (status === 'rejected' && !rejectionReason) {
      return res.status(400).json({ error: 'Rejection reason is required' });
    }

    const updateData = {
      status,
      rejectionReason: status === 'rejected' ? rejectionReason : null,
      updatedAt: new Date()
    };

    try {
      await firebaseDb.collection('od_requests').doc(id).update(updateData);
      res.json({ message: `OD Request ${status} successfully` });
    } catch (firebaseError) {
      // Demo mode
      const index = demoOdRequests.findIndex(r => r.id === id);
      if (index === -1) {
        return res.status(404).json({ error: 'OD Request not found' });
      }
      demoOdRequests[index] = { ...demoOdRequests[index], ...updateData };
      res.json({ message: `OD Request ${status} successfully (demo)` });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const submitODReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { reportContent } = req.body;
    const userId = req.user.uid || req.user.id;

    if (!reportContent) {
      return res.status(400).json({ error: 'Report content is required' });
    }

    const updateData = {
      reportContent,
      reportSubmittedAt: new Date()
    };

    try {
      // Verify owner
      const docRef = firebaseDb.collection('od_requests').doc(id);
      const doc = await docRef.get();
      if (!doc.exists) return res.status(404).json({ error: 'OD Request not found' });
      if (doc.data().userId !== userId) return res.status(403).json({ error: 'Not your request' });
      if (doc.data().status !== 'accepted') return res.status(400).json({ error: 'OD Request must be accepted to submit report' });

      await docRef.update(updateData);
      res.json({ message: 'Report submitted successfully' });
    } catch (firebaseError) {
      // Demo mode
      const reqDemo = demoOdRequests.find(r => r.id === id);
      if (!reqDemo) return res.status(404).json({ error: 'OD Request not found' });
      if (reqDemo.userId !== userId) return res.status(403).json({ error: 'Not your request' });
      if (reqDemo.status !== 'accepted') return res.status(400).json({ error: 'OD Request must be accepted to submit report' });

      Object.assign(reqDemo, updateData);
      res.json({ message: 'Report submitted successfully (demo)' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
