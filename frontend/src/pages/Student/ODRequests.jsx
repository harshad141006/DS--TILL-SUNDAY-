import React, { useState, useEffect } from 'react';
import { Box, Typography, Button, Card, CardContent, Table, TableBody, TableCell, TableHead, TableRow, Dialog, DialogTitle, DialogContent, DialogActions, TextField, CircularProgress, Chip, Alert } from '@mui/material';
import { Visibility } from '@mui/icons-material';
import { studentService } from '../../services';

const ODRequests = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openApply, setOpenApply] = useState(false);
  const [openReport, setOpenReport] = useState(false);
  const [openRejectReason, setOpenRejectReason] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [selectedRejectionReason, setSelectedRejectionReason] = useState('');
  const [formData, setFormData] = useState({ startDate: '', endDate: '', reason: '', paymentProof: '', appliedScreenshot: '' });
  const [reportContent, setReportContent] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const res = await studentService.getODRequests();
      setRequests(res.data);
    } catch (err) {
      console.error('Failed to fetch OD requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const compressImageFile = (file, maxWidth = 1024, quality = 0.72) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Could not read image file'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });

  const handleApply = async () => {
    setErrorMsg('');
    if (!formData.paymentProof || !formData.appliedScreenshot) {
      setErrorMsg('Both payment proof and applied screenshot are required.');
      return;
    }
    try {
      setSubmitting(true);
      await studentService.applyOD(formData.startDate, formData.endDate, formData.reason, formData.paymentProof, formData.appliedScreenshot);
      setOpenApply(false);
      setFormData({ startDate: '', endDate: '', reason: '', paymentProof: '', appliedScreenshot: '' });
      fetchRequests();
    } catch (err) {
      console.error('Failed to apply OD:', err);
      const detail = err.response?.data?.detail;
      const message = typeof detail === 'string'
        ? detail
        : err.message === 'Network Error'
          ? 'Could not reach server. Check that the backend is running and try smaller image files.'
          : err.message || 'Failed to apply OD';
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReport = async () => {
    try {
      await studentService.submitODReport(selectedRequestId, reportContent);
      setOpenReport(false);
      setReportContent('');
      fetchRequests();
    } catch (err) {
      console.error('Failed to submit report:', err);
      alert(err.response?.data?.detail || 'Failed to submit report');
    }
  };

  const handleFileChange = async (e, field) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please upload an image file (JPEG or PNG).');
      return;
    }
    try {
      setErrorMsg('');
      const compressed = await compressImageFile(file);
      setFormData(prev => ({ ...prev, [field]: compressed }));
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to process image. Please try a different file.');
    }
  };

  const getStatusColor = (status) => {
    if (status === 'accepted') return 'success';
    if (status === 'rejected') return 'error';
    return 'warning';
  };

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" fontWeight="bold">On-Duty (OD) Requests</Typography>
        <Button variant="contained" color="primary" onClick={() => { setOpenApply(true); setErrorMsg(''); }}>Apply for OD</Button>
      </Box>

      <Card>
        <CardContent>
          {loading ? (
            <CircularProgress />
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Start Date</TableCell>
                  <TableCell>End Date</TableCell>
                  <TableCell>Reason</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {requests.length === 0 ? (
                  <TableRow><TableCell colSpan={5} align="center">No OD requests found.</TableCell></TableRow>
                ) : (
                  requests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell>{new Date(req.startDate).toLocaleDateString()}</TableCell>
                      <TableCell>{new Date(req.endDate).toLocaleDateString()}</TableCell>
                      <TableCell>{req.reason}</TableCell>
                      <TableCell>
                        <Chip label={req.status.toUpperCase()} color={getStatusColor(req.status)} />
                        {req.status === 'rejected' && req.rejectionReason && (
                          <Typography variant="caption" display="block" color="error" sx={{ mt: 0.5 }}>
                            {req.rejectionReason}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {req.status === 'accepted' && !req.reportContent && (
                          <Button size="small" variant="outlined" onClick={() => { setSelectedRequestId(req.id); setOpenReport(true); }}>
                            Submit Report
                          </Button>
                        )}
                        {req.status === 'accepted' && req.reportContent && (
                          <Typography variant="caption" color="success.main">Report Submitted</Typography>
                        )}
                        {req.status === 'rejected' && req.rejectionReason && (
                          <Button
                            size="small"
                            variant="text"
                            color="error"
                            startIcon={<Visibility />}
                            onClick={() => { setSelectedRejectionReason(req.rejectionReason); setOpenRejectReason(true); }}
                          >
                            View Reason
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={openApply} onClose={() => setOpenApply(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Apply for OD</DialogTitle>
        <DialogContent>
          {errorMsg && <Alert severity="error" sx={{ mb: 2 }}>{errorMsg}</Alert>}
          <Box display="flex" flexDirection="column" gap={2} mt={1}>
            <TextField label="Start Date" type="date" InputLabelProps={{ shrink: true }} value={formData.startDate} onChange={e => setFormData({ ...formData, startDate: e.target.value })} fullWidth required />
            <TextField label="End Date" type="date" InputLabelProps={{ shrink: true }} value={formData.endDate} onChange={e => setFormData({ ...formData, endDate: e.target.value })} fullWidth required />
            <TextField label="Reason for OD" multiline rows={3} value={formData.reason} onChange={e => setFormData({ ...formData, reason: e.target.value })} fullWidth required />

            <Box>
              <Typography variant="body2" fontWeight="bold" gutterBottom>Payment Proof *</Typography>
              <Typography variant="caption" color="textSecondary" display="block" sx={{ mb: 1 }}>Attach proof of payment for the OD</Typography>
              <input type="file" accept="image/*,.pdf" onChange={(e) => handleFileChange(e, 'paymentProof')} required />
              {formData.paymentProof && <Typography variant="caption" color="success.main">File attached</Typography>}
            </Box>
            <Box>
              <Typography variant="body2" fontWeight="bold" gutterBottom>Applied Screenshot *</Typography>
              <Typography variant="caption" color="textSecondary" display="block" sx={{ mb: 1 }}>Attach screenshot showing OD application submitted</Typography>
              <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'appliedScreenshot')} required />
              {formData.appliedScreenshot && <Typography variant="caption" color="success.main">File attached</Typography>}
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenApply(false)}>Cancel</Button>
          <Button
            onClick={handleApply}
            variant="contained"
            disabled={submitting || !formData.startDate || !formData.endDate || !formData.reason || !formData.paymentProof || !formData.appliedScreenshot}
          >
            {submitting ? 'Submitting...' : 'Submit'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openReport} onClose={() => setOpenReport(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Submit OD Participation Report</DialogTitle>
        <DialogContent>
          <Box display="flex" flexDirection="column" gap={2} mt={1}>
            <Typography variant="body2" color="textSecondary">
              After your OD is approved, submit a report describing your participation in the event/activity.
            </Typography>
            <TextField label="Participation Report" multiline rows={5} value={reportContent} onChange={e => setReportContent(e.target.value)} fullWidth required placeholder="Describe your participation, learnings, and outcomes..." />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenReport(false)}>Cancel</Button>
          <Button onClick={handleSubmitReport} variant="contained" disabled={!reportContent.trim()}>Submit Report</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openRejectReason} onClose={() => setOpenRejectReason(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Rejection Reason</DialogTitle>
        <DialogContent>
          <Typography variant="body1" sx={{ mt: 1 }}>{selectedRejectionReason}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenRejectReason(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ODRequests;
