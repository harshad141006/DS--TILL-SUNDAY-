import React, { useEffect, useState, useRef } from 'react';
import { Box, Card, CardContent, Typography, Button, Alert, CircularProgress, Grid, Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem, LinearProgress, Paper, useTheme, useMediaQuery, IconButton } from '@mui/material';
import { useCamera, useGeolocation } from '../../hooks';
import { studentService, attendanceService, timetableService } from '../../services';
import { PhotoCamera, LocationOn, Wifi, Send, CheckCircle, Warning, Stop, LocalCafe, School, AccessTime, Close } from '@mui/icons-material';
import { Capacitor } from '@capacitor/core';
import { CapacitorWifi } from '@capgo/capacitor-wifi';

const StudentAttendance = () => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  
  const [activeSessions, setActiveSessions] = useState([]);
  const [todayTimetable, setTodayTimetable] = useState(null);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);
  const [selectedSession, setSelectedSession] = useState(null);
  const [recordingProgress, setRecordingProgress] = useState(0);
  
  // Dialog controls
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [odOpen, setOdOpen] = useState(false);
  
  // Geolocation & WiFi mock
  const { location, error: geoError, loading: geoLoading, getLocation } = useGeolocation();
  const [wifiBssid, setWifiBssid] = useState('AA:BB:CC:DD:EE:FF'); // Default College BSSID
  const [odReason, setOdReason] = useState('');
  
  // Status messages
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  
  // Camera hooks
  const { startCamera, stopCamera, stream, error: cameraError } = useCamera();

  const fetchActiveSessions = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      setSuccessMsg('');
      const [res, timeRes] = await Promise.all([
        attendanceService.getActiveSessions(),
        timetableService.getTodayTimetable().catch(() => ({ data: null }))
      ]);
      setActiveSessions(res.data || []);
      setTodayTimetable(timeRes.data || null);
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to load active attendance sessions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActiveSessions();
  }, []);

  const handleOpenVerify = async (session) => {
    setSelectedSession(session);
    setVerifyOpen(true);
    setSuccessMsg('');
    setErrorMsg('');
    
    // Automatically trigger GPS lookup
    await getLocation();
    
    // Initialise camera
    setTimeout(async () => {
      if (videoRef.current) {
        await startCamera(videoRef.current);
      }
    }, 100);
  };

  const handleCloseVerify = () => {
    stopCamera();
    setVerifyOpen(false);
    setSelectedSession(null);
  };

  // Instant frame capture instead of video recording

  const handleScanFace = async () => {
    if (!selectedSession || !location) {
      setErrorMsg('Missing session info or location details.');
      return;
    }
    
    setMarking(true);
    setErrorMsg('');
    setSuccessMsg('');
    setRecordingProgress(0);

    try {
      let finalBssid = wifiBssid;
      let finalRssi = null;

      if (Capacitor.isNativePlatform()) {
        try {
          const permissionStatus = await CapacitorWifi.requestPermissions();
          if (permissionStatus.location === 'granted') {
            const wifiInfo = await CapacitorWifi.getWifiInfo();
            if (wifiInfo.bssid) {
              finalBssid = wifiInfo.bssid;
              finalRssi = wifiInfo.rssi !== undefined ? parseInt(wifiInfo.rssi) : null;
            }
          } else {
            console.warn("WiFi Location permission denied.");
          }
        } catch (wifiErr) {
          console.error("Failed to fetch native WiFi details:", wifiErr);
          throw new Error('Could not read WiFi details. Please ensure location permissions are granted in device settings.');
        }
      }

      // Capture a single frame instead of video
      const videoElement = videoRef.current;
      const canvasElement = canvasRef.current;
      if (!videoElement || !videoElement.srcObject || !canvasElement) {
        throw new Error("Camera stream not available.");
      }

      // Briefly show progress bar as 100% for instant feedback
      setRecordingProgress(100);

      canvasElement.width = videoElement.videoWidth;
      canvasElement.height = videoElement.videoHeight;
      const ctx = canvasElement.getContext('2d');
      ctx.drawImage(videoElement, 0, 0, canvasElement.width, canvasElement.height);
      const base64Image = canvasElement.toDataURL('image/jpeg', 0.8);
      
      // Mark attendance
      const response = await studentService.markAttendance(
        selectedSession.id,
        base64Image, // imageData
        null,        // videoData
        location.latitude,
        location.longitude,
        finalBssid,
        finalRssi,
        false // hotspotOnly = false
      );
      
      setSuccessMsg(response.data.message || 'Attendance marked successfully!');
      setTimeout(() => {
        handleCloseVerify();
        fetchActiveSessions();
      }, 2000);
    } catch (err) {
      console.error(err);
      setErrorMsg(err.response?.data?.detail || err.message || 'Verification and marking process failed.');
    } finally {
      setMarking(false);
      setRecordingProgress(0);
    }
  };

  const handleMarkHotspot = async (session) => {
    setMarking(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      let finalBssid = wifiBssid;
      let finalRssi = null;

      if (Capacitor.isNativePlatform()) {
        try {
          const permissionStatus = await CapacitorWifi.requestPermissions();
          if (permissionStatus.location === 'granted') {
            const wifiInfo = await CapacitorWifi.getWifiInfo();
            if (wifiInfo.bssid) {
              finalBssid = wifiInfo.bssid;
              finalRssi = wifiInfo.rssi !== undefined ? parseInt(wifiInfo.rssi) : null;
            }
          } else {
            console.warn("WiFi Location permission denied.");
          }
        } catch (wifiErr) {
          console.error("Failed to fetch native WiFi details:", wifiErr);
          throw new Error('Could not read WiFi details. Please ensure location permissions are granted in device settings.');
        }
      } else {
        // Automatically send the faculty's hotspot BSSID if we are in the web mockup
        if (session.hotspot_bssid) {
          finalBssid = session.hotspot_bssid;
        }
      }
      
      // Location could be mocked or fetched if needed, but the primary validation is wifi
      const lat = location ? location.latitude : 0;
      const lng = location ? location.longitude : 0;

      const response = await studentService.markAttendance(
        session.id,
        null, // imageData
        null, // videoData
        lat,
        lng,
        finalBssid,
        finalRssi,
        true // hotspotOnly = true
      );
      
      setSuccessMsg(response.data.message || 'Attendance marked successfully via Hotspot!');
      setTimeout(() => {
        fetchActiveSessions();
      }, 2000);
    } catch (err) {
      console.error(err);
      setErrorMsg(err.response?.data?.detail || err.message || 'Hotspot marking failed.');
    } finally {
      setMarking(false);
    }
  };

  const handleOpenOD = (session) => {
    setSelectedSession(session);
    setOdOpen(true);
    setOdReason('');
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleCloseOD = () => {
    setOdOpen(false);
    setSelectedSession(null);
  };

  const handleSubmitOD = async () => {
    if (!odReason.trim()) {
      setErrorMsg('Please enter a valid reason for OD.');
      return;
    }
    
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    
    try {
      const res = await studentService.submitODRequest(selectedSession.id, odReason);
      setSuccessMsg(res.data.message || 'OD request submitted successfully.');
      handleCloseOD();
      fetchActiveSessions();
    } catch (err) {
      console.error(err);
      setErrorMsg(err.response?.data?.detail || 'Failed to submit OD request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 1, fontWeight: 800, background: 'linear-gradient(to right, #667eea, #764ba2)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
        Mark Attendance
      </Typography>
      <Typography color="textSecondary" variant="subtitle1" sx={{ mb: 4 }}>
        Mark attendance for ongoing sessions using facial recognition, geofencing, and wifi checks.
      </Typography>

      {successMsg && <Alert severity="success" sx={{ mb: 3, borderRadius: '12px' }}>{successMsg}</Alert>}
      {errorMsg && <Alert severity="error" sx={{ mb: 3, borderRadius: '12px' }}>{errorMsg}</Alert>}

      {!Capacitor.isNativePlatform() && (
        <Card sx={{ mb: 4, borderRadius: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0', bgcolor: '#f8fafc' }}>
          <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
            <Box sx={{ p: 1.5, bgcolor: '#fff', borderRadius: '50%', display: 'flex', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
              <Wifi sx={{ color: 'primary.main' }} />
            </Box>
            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>Web Testing: Mock Wi-Fi Network</Typography>
              <Typography variant="caption" color="textSecondary" sx={{ mb: 1, display: 'block' }}>
                Select the network your browser will pretend to be connected to during attendance marking.
              </Typography>
              <TextField
                select
                value={wifiBssid}
                onChange={(e) => setWifiBssid(e.target.value)}
                variant="outlined"
                size="small"
                fullWidth
                sx={{ bgcolor: '#fff' }}
              >
                <MenuItem value="AA:BB:CC:DD:EE:FF">College Default (AA:BB:CC:DD:EE:FF)</MenuItem>
                {activeSessions.filter(s => s.hotspot_bssid).map(session => (
                  <MenuItem key={`hotspot-${session.id}`} value={session.hotspot_bssid}>
                    Teacher Hotspot: {session.hotspot_ssid} ({session.subject_code})
                  </MenuItem>
                ))}
                <MenuItem value="BB:BB:BB:BB:BB:BB">Mock Faculty Hotspot (BB:BB:BB:BB:BB:BB)</MenuItem>
                <MenuItem value="99:99:99:99:99:99">Unauthorized WiFi Network</MenuItem>
              </TextField>
            </Box>
          </Box>
        </Card>
      )}

      {/* Today's Timetable Section */}
      <Card sx={{ mb: 4, borderRadius: '16px', boxShadow: '0 8px 24px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
        <Box sx={{ p: 2.5, bgcolor: '#1e293b', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight="bold">
            Today's Timetable ({todayTimetable?.day_of_week || 'N/A'})
          </Typography>
          <Button variant="outlined" size="small" onClick={fetchActiveSessions} sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.3)' }}>
            Refresh
          </Button>
        </Box>
        <CardContent sx={{ p: 0 }}>
          {loading ? (
             <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>
          ) : (!todayTimetable?.periods || todayTimetable.periods.length === 0) ? (
            <Typography color="textSecondary" sx={{ p: 4, textAlign: 'center' }}>No classes scheduled for today.</Typography>
          ) : (
            [...todayTimetable.periods].sort((a, b) => a.start_time.localeCompare(b.start_time)).map((p, pIdx) => {
              const session = !p.is_break ? activeSessions.find(s => 
                s.subject_name?.toLowerCase().includes(p.title.toLowerCase()) || 
                p.title.toLowerCase().includes(s.subject_code?.toLowerCase()) ||
                s.subject_code?.toLowerCase() === p.title.toLowerCase() ||
                s.subject_name?.toLowerCase() === p.title.toLowerCase()
              ) : null;
              
              return (
              <Box 
                key={pIdx} 
                sx={{ 
                  p: 3, 
                  borderBottom: '1px solid #f1f5f9',
                  bgcolor: p.is_break ? '#fffaf0' : (session ? '#f0f9ff' : '#ffffff'),
                  borderLeft: `4px solid ${p.is_break ? '#ed8936' : (session ? '#3b82f6' : '#cbd5e1')}`,
                  transition: 'background-color 0.2s',
                  '&:hover': { bgcolor: p.is_break ? '#fffaf0' : (session ? '#e0f2fe' : '#f8fafc') }
                }}
              >
                <Grid container alignItems="center" spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="subtitle1" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: '#1e293b' }}>
                      {p.is_break ? <LocalCafe color="secondary" /> : <School color={session ? 'primary' : 'action'} />}
                      {p.is_break ? p.title : `Lecture ${pIdx + 1} - ${session ? session.subject_name : p.title}`}
                      {session && <Typography component="span" variant="caption" sx={{ bgcolor: 'primary.main', color: 'white', px: 1, py: 0.25, borderRadius: '4px', fontWeight: 'bold' }}>ACTIVE</Typography>}
                    </Typography>
                    <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
                      <AccessTime fontSize="small" /> {p.start_time} - {p.end_time}
                    </Typography>
                    {session && session.session_title && (
                      <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 0.5, ml: 4 }}>
                        Topic: {session.session_title}
                      </Typography>
                    )}
                  </Grid>
                  
                  {!p.is_break && (
                    <Grid item xs={12} sm={6} sx={{ display: 'flex', justifyContent: isMobile ? 'flex-start' : 'flex-end', alignItems: 'center' }}>
                      {session ? (
                        session.already_marked ? (
                          <Alert severity="success" icon={<CheckCircle />} sx={{ py: 0, px: 2, borderRadius: '8px' }}>
                            Present
                          </Alert>
                        ) : session.od_status ? (
                          <Alert severity="warning" icon={<Warning />} sx={{ py: 0, px: 2, borderRadius: '8px' }}>
                            OD: {session.od_status.toUpperCase()}
                          </Alert>
                        ) : (
                          <Box sx={{ display: 'flex', gap: 1 }}>
                            <Button
                              variant="contained"
                              color="primary"
                              onClick={() => handleOpenVerify(session)}
                              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 'bold' }}
                            >
                              Mark Present
                            </Button>
                            {session.allow_faculty_hotspot && (
                              <Button
                                variant="contained"
                                color="warning"
                                onClick={() => handleMarkHotspot(session)}
                                disabled={marking}
                                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 'bold' }}
                              >
                                Hotspot
                              </Button>
                            )}
                          </Box>
                        )
                      ) : (
                        <Typography variant="caption" color="textSecondary" sx={{ fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <AccessTime fontSize="small" /> Waiting for faculty to start
                        </Typography>
                      )}
                    </Grid>
                  )}
                </Grid>
              </Box>
            )})
          )}
        </CardContent>
      </Card>

      {/* Face Verification & GPS Marking Dialog */}
      <Dialog 
        open={verifyOpen} 
        onClose={handleCloseVerify} 
        maxWidth="sm" 
        fullWidth 
        fullScreen={isMobile}
        PaperProps={{ 
          style: { 
            borderRadius: isMobile ? 0 : '24px',
            backgroundColor: isMobile ? '#000' : '#fff',
            color: isMobile ? '#fff' : 'inherit',
          } 
        }}
      >
        <DialogTitle sx={{ 
          fontWeight: 'bold', 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          color: isMobile ? '#fff' : 'inherit'
        }}>
          {selectedSession?.subject_name}
          {isMobile && (
            <IconButton onClick={handleCloseVerify} sx={{ color: 'white' }}>
              <Close />
            </IconButton>
          )}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, mt: 1 }}>
            <Box sx={{ 
              position: 'relative', 
              width: '100%', 
              height: isMobile ? '60vh' : 'auto',
              maxWidth: isMobile ? '100%' : '320px', 
              aspectRatio: isMobile ? 'auto' : '4/3', 
              borderRadius: isMobile ? '24px' : '16px', 
              bgcolor: '#000', 
              overflow: 'hidden', 
              border: isMobile ? 'none' : '4px solid #e2e8f0',
              boxShadow: isMobile ? 'none' : '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              display: 'flex', 
              justifyContent: 'center', 
              alignItems: 'center' 
            }}>
              {stream ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
                />
              ) : (
                <CircularProgress size={30} sx={{ color: 'white' }} />
              )}
              {/* Target Oval */}
              {stream && (
                <Box sx={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: isMobile ? '70%' : '60%',
                  height: isMobile ? '60%' : '75%',
                  border: '4px solid rgba(255,255,255,0.7)',
                  borderRadius: '50%',
                  pointerEvents: 'none',
                  boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)',
                  transition: 'all 0.3s ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }} />
              )}
            </Box>

            <canvas ref={canvasRef} style={{ display: 'none' }} />

            {/* Progress Bar for Image Capture */}
            {marking && (
              <Box sx={{ width: '100%', mt: 2 }}>
                <Typography variant="caption" sx={{ color: isMobile ? '#fff' : 'textSecondary', mb: 0.5, display: 'block', textAlign: 'center' }}>
                  Capturing face for verification...
                </Typography>
                <LinearProgress variant="determinate" value={recordingProgress} sx={{ height: 8, borderRadius: 4 }} />
              </Box>
            )}

            {/* Verification Stats */}
            <Box sx={{ 
              width: '100%', 
              bgcolor: isMobile ? 'rgba(255,255,255,0.1)' : '#f8fafc', 
              p: 2, 
              borderRadius: '16px', 
              border: isMobile ? '1px solid rgba(255,255,255,0.2)' : '1px solid #e2e8f0',
              backdropFilter: isMobile ? 'blur(10px)' : 'none'
            }}>
              {/* Geolocation */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
                <Box sx={{ p: 1, bgcolor: isMobile ? 'rgba(0,0,0,0.3)' : '#fff', borderRadius: '50%', display: 'flex' }}>
                  <LocationOn sx={{ color: location ? (isMobile ? '#4ade80' : 'success.main') : (isMobile ? '#fbbf24' : 'warning.main') }} />
                </Box>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 'bold' }}>GPS Geolocation</Typography>
                  {geoLoading ? (
                    <Typography variant="caption" sx={{ color: isMobile ? 'rgba(255,255,255,0.7)' : 'text.secondary' }}>Locating satellite position...</Typography>
                  ) : location ? (
                    <Typography variant="caption" sx={{ color: isMobile ? '#4ade80' : 'success.main' }}>
                      Lat: {location.latitude.toFixed(5)}, Lon: {location.longitude.toFixed(5)} (Acc: {location.accuracy?.toFixed(1)}m)
                    </Typography>
                  ) : (
                    <Typography variant="caption" sx={{ color: isMobile ? '#f87171' : 'error.main' }}>{geoError || 'GPS coordinates failed to load.'}</Typography>
                  )}
                </Box>
              </Box>

              {/* Removed Wifi Config selector since it is now global */}
            </Box>
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: isMobile ? 3 : 3, pb: isMobile ? 4 : 3, justifyContent: 'center', bgcolor: isMobile ? '#000' : 'transparent' }}>
          {!isMobile && (
            <Button onClick={handleCloseVerify} variant="outlined" sx={{ borderRadius: '12px', px: 3 }}>
              Cancel
            </Button>
          )}
          <Button
            onClick={handleScanFace}
            variant="contained"
            disabled={marking || !location || !stream}
            startIcon={marking ? <CircularProgress size={18} color="inherit" /> : <PhotoCamera />}
            fullWidth={isMobile}
            sx={{ borderRadius: '12px', fontWeight: 'bold', py: 1.5, px: 4, boxShadow: '0 8px 16px rgba(102,126,234,0.3)' }}
          >
            {marking ? 'Recording & Verifying...' : 'Start Scan'}
          </Button>
        </DialogActions>
      </Dialog>

      <style>{`
        @keyframes pulse {
          0% { opacity: 1; }
          50% { opacity: 0.4; }
          100% { opacity: 1; }
        }
      `}</style>

      {/* On Duty Dialog */}
      <Dialog open={odOpen} onClose={handleCloseOD} maxWidth="xs" fullWidth PaperProps={{ style: { borderRadius: '16px' } }}>
        <DialogTitle sx={{ fontWeight: 'bold' }}>
          Apply for On Duty (OD)
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
            If you are representing college sports/cultural clubs or attending approved off-campus placement drives during this class, enter your reason below.
          </Typography>
          <TextField
            label="Reason for OD"
            value={odReason}
            onChange={(e) => setOdReason(e.target.value)}
            multiline
            rows={4}
            fullWidth
            required
            variant="outlined"
            placeholder="e.g. Attending placement drive in Block A Seminar hall, sports tournament, etc."
          />
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={handleCloseOD} variant="outlined" sx={{ borderRadius: '8px' }}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmitOD}
            variant="contained"
            color="secondary"
            startIcon={<Send />}
            sx={{ borderRadius: '8px', fontWeight: 'bold' }}
          >
            Submit Request
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default StudentAttendance;
