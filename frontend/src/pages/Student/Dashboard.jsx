import React, { useEffect, useState } from 'react';
import { Box, Grid, Card, CardContent, Typography, Button, CircularProgress, List, ListItem, ListItemText, Divider, Alert, Chip } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks';
import { studentService, notificationService, timetableService } from '../../services';
import { Person, CameraAlt, NotificationsActive, Campaign, School, LocalCafe, AccessTime, Assignment } from '@mui/icons-material';

const StudentDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ percentage: 0, status: 'warning', periodWiseBreakdown: {} });
  const [history, setHistory] = useState([]);
  const [odRequests, setOdRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [todayTimetable, setTodayTimetable] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [faceStatus, setFaceStatus] = useState({ registered: false, model_loaded: false });
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        // Fetch stats
        const statsRes = await studentService.getAttendancePercentage();
        const percentageValue = Number(statsRes.data.percentage) || statsRes.data.attendance_percentage || 0;
        setStats({
          percentage: percentageValue,
          status: statsRes.data.status || (percentageValue >= 75 ? 'success' : 'warning'),
          periodWiseBreakdown: statsRes.data.periodWiseBreakdown || {}
        });

        // Fetch recent records and OD status
        const [historyRes, odRes, faceRes] = await Promise.all([
          studentService.getAttendanceHistory(),
          studentService.getODRequests().catch(() => ({ data: [] })),
          studentService.getFaceStatus().catch(() => ({ data: { registered: false } }))
        ]);
        setHistory((historyRes.data.records || historyRes.data.attendance_records || []).slice(0, 5));
        setOdRequests(Array.isArray(odRes.data) ? odRes.data.slice(0, 5) : []);
        setFaceStatus(faceRes.data || { registered: false });

        // Fetch notifications, timetable, and announcements
        try {
          const [notifRes, timeRes, annRes] = await Promise.all([
            notificationService.list().catch(() => ({ data: [] })),
            timetableService.getTodayTimetable().catch(() => ({ data: null })),
            studentService.getAnnouncements().catch(() => ({ data: [] }))
          ]);
          setNotifications(Array.isArray(notifRes.data) ? notifRes.data.slice(0, 4) : []);
          setTodayTimetable(timeRes.data || null);
          setAnnouncements(Array.isArray(annRes.data) ? annRes.data.slice(0, 3) : []);
        } catch (fetchErr) {
          console.error('Failed to fetch additional data:', fetchErr);
        }
      } catch (err) {
        console.error(err);
        setError('Failed to load dashboard data. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '80vh' }}>
        <CircularProgress size={60} thickness={4} />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, background: 'linear-gradient(to right, #667eea, #764ba2)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Welcome back, {(user?.displayName || user?.name || 'Student').split(' ')[0]}!
          </Typography>
          <Typography color="textSecondary" variant="subtitle1">
            Track your classes, mark your attendance, and manage face registrations.
          </Typography>
        </Box>
        <Button
          variant="contained"
          color="primary"
          startIcon={<CameraAlt />}
          onClick={() => navigate('/student/attendance')}
          sx={{ borderRadius: '12px', px: 3, py: 1.2, textTransform: 'none', fontWeight: 'bold', boxShadow: '0 4px 14px 0 rgba(102, 126, 234, 0.4)', backgroundImage: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}
        >
          Mark Attendance
        </Button>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      <Grid container spacing={3}>
        {/* Attendance Card */}
        <Grid item xs={12} md={4}>
          <Card sx={{ height: '100%', borderRadius: '16px', boxShadow: '0 10px 20px rgba(0,0,0,0.05)', overflow: 'visible', position: 'relative' }}>
            <CardContent sx={{ display: 'flex', flexDirection: 'column', p: 4 }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>
                Period-Wise Daily Attendance
              </Typography>
              <Typography variant="caption" color="textSecondary" sx={{ mb: 2, display: 'block' }}>
                Single-day attendance % per period (not cumulative total)
              </Typography>
              <Box sx={{ maxHeight: '220px', overflowY: 'auto' }}>
                {Object.keys(stats.periodWiseBreakdown || {}).length === 0 ? (
                  <Typography color="textSecondary">No attendance recorded.</Typography>
                ) : (
                  Object.keys(stats.periodWiseBreakdown || {}).sort((a, b) => new Date(b) - new Date(a)).map(date => (
                    <Box key={date} sx={{ mb: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                        <Typography variant="subtitle2" fontWeight="bold">{date}</Typography>
                        <Chip
                          label={`Day: ${stats.periodWiseBreakdown[date].daily ?? 0}%`}
                          size="small"
                          color={(stats.periodWiseBreakdown[date].daily ?? 0) >= 75 ? 'success' : 'warning'}
                        />
                      </Box>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
                        {Object.entries(stats.periodWiseBreakdown[date])
                          .filter(([key]) => key !== 'daily')
                          .map(([period, pct]) => (
                            <Chip
                              key={period}
                              label={`${period}: ${pct}%`}
                              size="small"
                              color={pct >= 75 ? 'success' : pct > 0 ? 'warning' : 'error'}
                              variant="outlined"
                            />
                          ))}
                      </Box>
                    </Box>
                  ))
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Profile Card */}
        <Grid item xs={12} md={4}>
          <Card sx={{ height: '100%', borderRadius: '16px', boxShadow: '0 10px 20px rgba(0,0,0,0.05)' }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 3 }}>
                Student Profile
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                <Person sx={{ fontSize: 40, color: 'primary.main', mr: 2 }} />
                <Box>
                  <Typography variant="h6">{user?.first_name} {user?.last_name}</Typography>
                  <Typography color="textSecondary" variant="body2">{user?.email}</Typography>
                </Box>
              </Box>
              <Divider sx={{ mb: 2 }} />
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography color="textSecondary" variant="caption">ROLE</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 'bold', textTransform: 'capitalize' }}>{user?.role}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography color="textSecondary" variant="caption">STATUS</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'success.main' }}>Active</Typography>
                </Grid>
              </Grid>
              <Button
                variant="outlined"
                fullWidth
                sx={{ mt: 3, borderRadius: '8px', textTransform: 'none' }}
                onClick={() => navigate('/student/profile')}
              >
                View Profile Settings
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Face Recognition Registration Quick Link */}
        <Grid item xs={12} md={4}>
          <Card sx={{ height: '100%', borderRadius: '16px', backgroundImage: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)', boxShadow: '0 10px 20px rgba(0,0,0,0.05)' }}>
            <CardContent sx={{ p: 4, display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between' }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>
                  AI Biometrics
                </Typography>
                <Typography color="textSecondary" variant="body2" sx={{ mb: 2 }}>
                  Your face data is encrypted into 512-dimensional vectors. No raw photos are saved. Register or update your face model now.
                </Typography>
                <Chip
                  label={faceStatus.registered ? 'Face Registered' : 'Not Registered'}
                  color={faceStatus.registered ? 'success' : 'warning'}
                  size="small"
                  sx={{ mb: 1, fontWeight: 'bold' }}
                />
                {faceStatus.registered && faceStatus.registered_at && (
                  <Typography variant="caption" color="textSecondary" display="block" sx={{ mb: 2 }}>
                    Last registered: {new Date(faceStatus.registered_at).toLocaleString()}
                  </Typography>
                )}
                {!faceStatus.registered && (
                  <Typography variant="caption" color="error" display="block" sx={{ mb: 2 }}>
                    You must register your face before marking attendance.
                  </Typography>
                )}
              </Box>
              <Button
                variant="contained"
                color="secondary"
                startIcon={<CameraAlt />}
                onClick={() => navigate('/student/register-face')}
                sx={{ borderRadius: '10px', textTransform: 'none', py: 1.2, fontWeight: 'bold' }}
              >
                Register / Update Face Data
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* OD Status Card */}
        <Grid item xs={12} md={4}>
          <Card sx={{ borderRadius: '16px', boxShadow: '0 10px 20px rgba(0,0,0,0.05)', height: '100%' }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 3, display: 'flex', alignItems: 'center' }}>
                <Assignment sx={{ color: 'primary.main', mr: 1 }} />
                On-Duty (OD) Status
              </Typography>
              {odRequests.length === 0 ? (
                <Typography color="textSecondary">No OD requests yet.</Typography>
              ) : (
                <List>
                  {odRequests.map((req, index) => (
                    <React.Fragment key={req.id || index}>
                      <ListItem sx={{ px: 0, py: 1, flexDirection: 'column', alignItems: 'flex-start' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', mb: 0.5 }}>
                          <Typography variant="body2" fontWeight="bold">
                            {new Date(req.startDate).toLocaleDateString()} – {new Date(req.endDate).toLocaleDateString()}
                          </Typography>
                          <Chip
                            label={req.status.toUpperCase()}
                            size="small"
                            color={req.status === 'accepted' ? 'success' : req.status === 'rejected' ? 'error' : 'warning'}
                          />
                        </Box>
                        <Typography variant="caption" color="textSecondary">{req.reason}</Typography>
                        {req.status === 'rejected' && req.rejectionReason && (
                          <Typography variant="caption" color="error" sx={{ mt: 0.5 }}>
                            Rejection: {req.rejectionReason}
                          </Typography>
                        )}
                        {req.status === 'accepted' && !req.reportContent && (
                          <Typography variant="caption" color="warning.main" sx={{ mt: 0.5 }}>
                            Report pending — submit in OD Requests
                          </Typography>
                        )}
                      </ListItem>
                      {index < odRequests.length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              )}
              <Button
                variant="outlined"
                fullWidth
                sx={{ mt: 2, borderRadius: '8px', textTransform: 'none' }}
                onClick={() => navigate('/student/od-requests')}
              >
                Manage OD Requests
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Recent History Table */}
        <Grid item xs={12} md={8}>
          <Card sx={{ borderRadius: '16px', boxShadow: '0 10px 20px rgba(0,0,0,0.05)', height: '100%' }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 3 }}>
                Recent Attendance Logs
              </Typography>
              {history.length === 0 ? (
                <Typography color="textSecondary">No attendance logs found yet.</Typography>
              ) : (
                <List>
                  {history.map((record, index) => (
                    <React.Fragment key={record._id || index}>
                      <ListItem sx={{ px: 0, py: 1.5 }}>
                        <ListItemText
                          primary={`Session marked: ${record.status.toUpperCase()}`}
                          secondary={new Date(record.marking_time || record.timestamp).toLocaleString()}
                        />
                        <Box sx={{ ml: 'auto', textAlign: 'right' }}>
                          <Typography variant="body2" sx={{ fontWeight: 'bold', color: record.status === 'present' ? 'success.main' : (record.status === 'od' ? 'info.main' : 'error.main') }}>
                            {record.status.toUpperCase()}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            Confidence: {((record.face_confidence || record.confidence || 0) * 100).toFixed(0)}%
                          </Typography>
                        </Box>
                      </ListItem>
                      {index < history.length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Notifications Card */}
        <Grid item xs={12} md={4}>
          <Card sx={{ borderRadius: '16px', boxShadow: '0 10px 20px rgba(0,0,0,0.05)', height: '100%' }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 3, display: 'flex', alignItems: 'center' }}>
                <NotificationsActive sx={{ color: 'primary.main', mr: 1 }} />
                Notifications
              </Typography>
              {notifications.length === 0 ? (
                <Typography color="textSecondary">No notifications to show.</Typography>
              ) : (
                <List>
                  {notifications.map((notif, index) => (
                    <React.Fragment key={notif.id || index}>
                      <ListItem sx={{ px: 0, py: 1, alignItems: 'flex-start' }} button onClick={() => navigate('/student/notifications')}>
                        <ListItemText
                          primary={notif.title}
                          secondary={notif.message}
                          primaryTypographyProps={{ style: { fontWeight: notif.read ? 'normal' : 'bold', fontSize: '0.9rem' } }}
                          secondaryTypographyProps={{ style: { fontSize: '0.8rem' } }}
                        />
                      </ListItem>
                      {index < notifications.length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Today's Timetable */}
        <Grid item xs={12} md={8}>
          <Card sx={{ borderRadius: '16px', boxShadow: '0 10px 20px rgba(0,0,0,0.05)', height: '100%', overflow: 'hidden' }}>
            <Box sx={{ p: 2, bgcolor: 'primary.main', color: 'white' }}>
              <Typography variant="h6" fontWeight="bold">
                Today's Timetable ({todayTimetable?.day_of_week || 'N/A'})
              </Typography>
            </Box>
            <CardContent sx={{ p: 3, maxHeight: '300px', overflowY: 'auto' }}>
              {(!todayTimetable?.periods || todayTimetable.periods.length === 0) ? (
                <Typography color="textSecondary">No classes scheduled for today.</Typography>
              ) : (
                [...todayTimetable.periods].sort((a, b) => a.start_time.localeCompare(b.start_time)).map((p, pIdx) => (
                  <Box 
                    key={pIdx} 
                    sx={{ 
                      p: 2, mb: 2, 
                      bgcolor: p.is_break ? '#fffaf0' : '#f8fafc',
                      borderLeft: `4px solid ${p.is_break ? '#ed8936' : '#667eea'}`,
                      borderRadius: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <Box>
                      <Typography variant="subtitle2" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {p.is_break ? <LocalCafe fontSize="small" color="secondary" /> : <School fontSize="small" color="primary" />}
                        {p.is_break ? p.title : `Lecture ${pIdx + 1}`}
                      </Typography>
                      <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                        <AccessTime fontSize="small" sx={{ fontSize: 16 }} /> {p.start_time} - {p.end_time}
                      </Typography>
                    </Box>
                  </Box>
                ))
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Advisor Announcements */}
        <Grid item xs={12} md={4}>
          <Card sx={{ borderRadius: '16px', boxShadow: '0 10px 20px rgba(0,0,0,0.05)', height: '100%' }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 3, display: 'flex', alignItems: 'center' }}>
                <Campaign sx={{ color: '#ed8936', mr: 1 }} />
                Advisor Announcements
              </Typography>
              {announcements.length === 0 ? (
                <Typography color="textSecondary">No new announcements from your advisor.</Typography>
              ) : (
                <List>
                  {announcements.map((ann, index) => (
                    <React.Fragment key={ann.id || index}>
                      <ListItem sx={{ px: 0, py: 1, alignItems: 'flex-start', flexDirection: 'column' }}>
                        <Typography variant="body2" sx={{ fontWeight: '500', mb: 0.5 }}>
                          {ann.message}
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          {new Date(ann.created_at).toLocaleString()}
                        </Typography>
                      </ListItem>
                      {index < announcements.length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default StudentDashboard;
