import React, { useState, useEffect } from 'react';
import { Box, Typography, Button, Card, CardContent, Table, TableBody, TableCell, TableHead, TableRow, Dialog, DialogTitle, DialogContent, DialogActions, TextField, CircularProgress, Chip, IconButton } from '@mui/material';
import { Check, Close, Visibility } from '@mui/icons-material';
import { advisorService } from '../../services';

const ODApproval = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openReject, setOpenReject] = useState(false);
  const [openProof, setOpenProof] = useState(false);
  const [proofTitle, setProofTitle] = useState('');
  const [proofContent, setProofContent] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const res = await advisorService.getPendingODRequests();
      setRequests(res.data);
    } catch (err) {
      console.error('Failed to fetch pending OD requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleApprove = async (id) => {
    try {
      await advisorService.updateODStatus(id, 'accepted', null);
      fetchRequests();
    } catch (err) {
      console.error('Failed to approve OD:', err);
      alert(err.response?.data?.detail || 'Failed to approve OD');
    }
  };

  const handleRejectClick = (id) => {
    setSelectedRequestId(id);
    setRejectionReason('');
    setOpenReject(true);
  };

  const handleRejectConfirm = async () => {
    try {
      await advisorService.updateODStatus(selectedRequestId, 'rejected', rejectionReason);
      setOpenReject(false);
      setRejectionReason('');
      fetchRequests();
    } catch (err) {
      console.error('Failed to reject OD:', err);
      alert(err.response?.data?.detail || 'Failed to reject OD');
    }
  };

  const handleViewProof = (title, content) => {
    setProofTitle(title);
    setProofContent(content);
    setOpenProof(true);
  };

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" fontWeight="bold">OD Approvals</Typography>
      </Box>

      <Card>
        <CardContent>
          {loading ? (
            <CircularProgress />
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Student</TableCell>
                  <TableCell>Date Range</TableCell>
                  <TableCell>Reason</TableCell>
                  <TableCell>Attachments</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Report</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {requests.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align="center">No OD requests found.</TableCell></TableRow>
                ) : (
                  requests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="bold">{req.userName}</Typography>
                        <Typography variant="caption" color="textSecondary">{req.userEmail}</Typography>
                      </TableCell>
                      <TableCell>
                        {new Date(req.startDate).toLocaleDateString()} - {new Date(req.endDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell>{req.reason}</TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                          {req.paymentProof && (
                            <Button size="small" variant="text" startIcon={<Visibility />} onClick={() => handleViewProof('Payment Proof', req.paymentProof)}>
                              Payment Proof
                            </Button>
                          )}
                          {req.appliedScreenshot && (
                            <Button size="small" variant="text" startIcon={<Visibility />} onClick={() => handleViewProof('Applied Screenshot', req.appliedScreenshot)}>
                              Applied Screenshot
                            </Button>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={req.status.toUpperCase()}
                          color={req.status === 'accepted' ? 'success' : req.status === 'rejected' ? 'error' : 'warning'}
                          size="small"
                        />
                        {req.status === 'rejected' && req.rejectionReason && (
                          <Typography variant="caption" display="block" color="error" sx={{ mt: 0.5 }}>
                            Reason: {req.rejectionReason}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {req.reportContent ? (
                          <Button size="small" variant="text" onClick={() => handleViewProof('Participation Report', req.reportContent)}>View Report</Button>
                        ) : req.status === 'accepted' ? 'Pending' : '—'}
                      </TableCell>
                      <TableCell>
                        {req.status === 'pending' && (
                          <>
                            <IconButton color="success" onClick={() => handleApprove(req.id)} title="Approve">
                              <Check />
                            </IconButton>
                            <IconButton color="error" onClick={() => handleRejectClick(req.id)} title="Reject">
                              <Close />
                            </IconButton>
                          </>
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

      <Dialog open={openReject} onClose={() => setOpenReject(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Reject OD Request</DialogTitle>
        <DialogContent>
          <Box display="flex" flexDirection="column" gap={2} mt={1}>
            <Typography variant="body2" color="textSecondary">Please provide a mandatory reason for rejection. The student will see this message on their dashboard.</Typography>
            <TextField
              label="Rejection Reason"
              multiline
              rows={3}
              value={rejectionReason}
              onChange={e => setRejectionReason(e.target.value)}
              fullWidth
              required
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenReject(false)}>Cancel</Button>
          <Button onClick={handleRejectConfirm} variant="contained" color="error" disabled={!rejectionReason.trim()}>Confirm Rejection</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openProof} onClose={() => setOpenProof(false)} maxWidth="md" fullWidth>
        <DialogTitle>{proofTitle}</DialogTitle>
        <DialogContent>
          {proofContent && proofContent.startsWith('data:image') ? (
            <Box sx={{ textAlign: 'center', mt: 1 }}>
              <img src={proofContent} alt={proofTitle} style={{ maxWidth: '100%', maxHeight: '500px' }} />
            </Box>
          ) : (
            <Typography variant="body1" sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>{proofContent}</Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenProof(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ODApproval;
