import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { apiClient, SITE_URL } from '../../src/api/client';
import { CourseSection, Lesson, LessonComment } from '../../src/types';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { useOffline } from '../../src/context/OfflineContext';

const VIDEO_HEIGHT = Math.round((Dimensions.get('window').width * 9) / 16);

function buildVideoHtml(videoUrl?: string | null, vdoEmbedUrl?: string | null): string | null {
  if (vdoEmbedUrl) {
    if (vdoEmbedUrl.trim().startsWith('<iframe')) {
      return `<!DOCTYPE html><html><body style="margin:0;background:#000;overflow:hidden">${vdoEmbedUrl.replace(
        /<iframe/i,
        '<iframe style="width:100vw;height:100vh;border:0"'
      )}</body></html>`;
    }
    return `<!DOCTYPE html><html><body style="margin:0;background:#000;overflow:hidden"><iframe src="${vdoEmbedUrl}" style="width:100vw;height:100vh;border:0" allow="encrypted-media; fullscreen" allowfullscreen></iframe></body></html>`;
  }

  if (!videoUrl) return null;
  const raw = videoUrl.trim();

  // YouTube extract
  const ytMatch = raw.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  if (ytMatch) {
    const embed = `https://www.youtube.com/embed/${ytMatch[1]}?rel=0&modestbranding=1&playsinline=1`;
    return `<!DOCTYPE html><html><body style="margin:0;background:#000;overflow:hidden"><iframe src="${embed}" style="width:100vw;height:100vh;border:0" allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>`;
  }

  // Direct MP4 / video file
  if (/\.(mp4|m3u8|webm)(\?|$)/i.test(raw)) {
    return `<!DOCTYPE html><html><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh"><video src="${raw}" controls playsinline style="width:100%;height:100%;object-fit:contain"></video></body></html>`;
  }

  if (raw.startsWith('<iframe')) {
    return `<!DOCTYPE html><html><body style="margin:0;background:#000;overflow:hidden">${raw}</body></html>`;
  }

  return `<!DOCTYPE html><html><body style="margin:0;background:#000;overflow:hidden"><iframe src="${raw}" style="width:100vw;height:100vh;border:0" allowfullscreen></iframe></body></html>`;
}

export default function ClassroomScreen() {
  const { courseId, lessonId: initialLessonId, offlineUri } = useLocalSearchParams<{
    courseId: string;
    lessonId?: string;
    offlineUri?: string;
  }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useAuth();
  const {
    progressMap,
    isDownloaded,
    getOfflineItem,
    downloadLessonVideo,
    downloadAttachment,
    openMaterial,
  } = useOffline();

  const [currentLessonId, setCurrentLessonId] = useState<string | null>(initialLessonId || null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [sections, setSections] = useState<CourseSection[]>([]);
  const [completedIds, setCompletedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  const [vdoEmbedUrl, setVdoEmbedUrl] = useState<string | null>(null);
  const [vdoLoading, setVdoLoading] = useState(false);
  const [vdoError, setVdoError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'lessons' | 'materials' | 'qa'>('lessons');
  const [comments, setComments] = useState<LessonComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [togglingDone, setTogglingDone] = useState(false);

  // Resolve first lesson if none supplied
  useEffect(() => {
    if (!courseId || currentLessonId) return;
    setLoading(true);
    apiClient
      .get(`/learning/${courseId}/first-lesson`)
      .then(({ data }) => {
        if (data?.lesson_id) {
          setCurrentLessonId(String(data.lesson_id));
        } else {
          Alert.alert('No Lessons', data?.message || 'No lessons found in this course yet.');
          setLoading(false);
        }
      })
      .catch((err) => {
        Alert.alert('Access Denied', err.response?.data?.message || 'Enroll in this course to access lessons.');
        router.back();
      });
  }, [courseId, currentLessonId, router]);

  // Fetch active lesson details + comments
  const fetchLesson = useCallback(async () => {
    if (!courseId || !currentLessonId) return;
    setLoading(true);
    try {
      const [lessonRes, commentsRes] = await Promise.allSettled([
        apiClient.get(`/learning/${courseId}/lessons/${currentLessonId}`),
        apiClient.get(`/learning/lessons/${currentLessonId}/comments`),
      ]);
      if (lessonRes.status === 'fulfilled') {
        const d = lessonRes.value.data;
        setLesson(d.lesson);
        setSections(d.sections || []);
        setCompletedIds(d.completed_lesson_ids || []);
      } else {
        Alert.alert('Locked', 'You need access to view this lesson.');
      }
      if (commentsRes.status === 'fulfilled') {
        setComments(Array.isArray(commentsRes.value.data) ? commentsRes.value.data : []);
      }
    } finally {
      setLoading(false);
    }
  }, [courseId, currentLessonId]);

  useEffect(() => {
    fetchLesson();
  }, [fetchLesson]);

  // Fetch VdoCipher OTP when lesson uses VdoCipher DRM
  const isVdoCipher = useMemo(() => {
    if (!lesson) return false;
    return Boolean(
      lesson.video_provider === 'vdocipher' ||
        (lesson.video_url &&
          (lesson.video_url.includes('vdocipher') ||
            lesson.video_url.includes('[vdo') ||
            /^[a-f0-9]{32}$/i.test(lesson.video_url.trim())))
    );
  }, [lesson]);

  useEffect(() => {
    if (!lesson || !isVdoCipher) {
      setVdoEmbedUrl(null);
      setVdoError(null);
      return;
    }
    setVdoLoading(true);
    setVdoError(null);
    apiClient
      .get(`/learning/lessons/${lesson.id}/vdocipher-otp`)
      .then(({ data }) => {
        setVdoEmbedUrl(data.embedUrl || null);
      })
      .catch((err) => {
        setVdoError(err.response?.data?.message || 'Could not initialize VdoCipher DRM playback.');
      })
      .finally(() => setVdoLoading(false));
  }, [lesson, isVdoCipher]);

  const handleToggleComplete = async () => {
    if (!lesson) return;
    setTogglingDone(true);
    try {
      const { data } = await apiClient.post(`/learning/lessons/${lesson.id}/progress`);
      if (data?.is_completed) {
        setCompletedIds((prev) => Array.from(new Set([...prev, lesson.id])));
      } else {
        setCompletedIds((prev) => prev.filter((id) => id !== lesson.id));
      }
    } catch {
      Alert.alert('Error', 'Could not update lesson progress.');
    } finally {
      setTogglingDone(false);
    }
  };

  const handlePostComment = async () => {
    if (!lesson || !newComment.trim()) return;
    setPostingComment(true);
    try {
      const { data } = await apiClient.post(`/learning/lessons/${lesson.id}/comments`, {
        content: newComment.trim(),
      });
      if (data?.comment) {
        setComments((prev) => [data.comment, ...prev]);
      }
      setNewComment('');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Could not post question.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleOpenAttachment = async (attachmentId: number, fileName: string, fileType: string) => {
    const saved = getOfflineItem(`attachment:${attachmentId}`);
    if (saved) {
      await openMaterial(saved);
      return;
    }
    const url = `${SITE_URL}/api/learning/attachments/${attachmentId}/download${
      token ? `?token=${encodeURIComponent(token)}` : ''
    }`;
    await WebBrowser.openBrowserAsync(url);
  };

  const handleSaveLessonOffline = async () => {
    if (!lesson) return;
    const res = await downloadLessonVideo({
      courseId: Number(courseId),
      courseTitle: lesson.section?.title || `Course #${courseId}`,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      videoUrl: lesson.video_url,
      isVdoCipher,
    });
    Alert.alert(res.ok ? 'Saved Offline' : 'Offline Download Info', res.message);
  };

  const handleSaveMaterialOffline = async (attId: number, fileName: string, fileType: string) => {
    if (!lesson) return;
    const res = await downloadAttachment({
      attachmentId: attId,
      fileName,
      fileType,
      courseId: Number(courseId),
      courseTitle: lesson.section?.title || `Course #${courseId}`,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      token,
    });
    Alert.alert(res.ok ? 'Saved Offline' : 'Download Failed', res.message);
  };

  const savedOfflineVideo = lesson ? getOfflineItem(`lesson:${lesson.id}`) : undefined;
  const effectiveOfflineVideoUri = offlineUri || savedOfflineVideo?.localUri || null;
  const videoHtml = effectiveOfflineVideoUri
    ? buildVideoHtml(effectiveOfflineVideoUri, null)
    : buildVideoHtml(lesson?.video_url, vdoEmbedUrl);
  const isDone = lesson ? completedIds.includes(lesson.id) : false;
  const lessonDownloadPct = lesson ? progressMap[`lesson:${lesson.id}`] : undefined;
  const lessonSavedOffline = lesson ? isDownloaded(`lesson:${lesson.id}`) : false;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }]}>
      {/* Cinema Video Area */}
      <View style={styles.playerBox}>
        {loading || vdoLoading ? (
          <View style={styles.playerCenter}>
            <ActivityIndicator size="large" color="#38bdf8" />
            <Text style={styles.playerMsg}>
              {vdoLoading ? 'Securing DRM video stream...' : 'Loading classroom...'}
            </Text>
          </View>
        ) : vdoError ? (
          <View style={styles.playerCenter}>
            <Ionicons name="alert-circle" size={32} color="#fb7185" />
            <Text style={styles.playerMsg}>{vdoError}</Text>
          </View>
        ) : videoHtml ? (
          <WebView
            source={{ html: videoHtml, baseUrl: SITE_URL }}
            allowsFullscreenVideo
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            domStorageEnabled
            style={styles.webview}
          />
        ) : (
          <View style={styles.playerCenter}>
            <Ionicons name="videocam-off-outline" size={34} color="#64748b" />
            <Text style={styles.playerMsg}>No video attached to this lesson.</Text>
          </View>
        )}
      </View>

      {/* Lesson Title + Complete Toggle */}
      {lesson && (
        <View style={[styles.titleBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.lessonHeading, { color: colors.text }]} numberOfLines={2}>
              {lesson.title}
            </Text>
            {lesson.section?.title && (
              <Text style={[styles.sectionSub, { color: colors.textMuted }]} numberOfLines={1}>
                {lesson.section.title}
              </Text>
            )}
          </View>
          <TouchableOpacity
            disabled={lessonDownloadPct !== undefined}
            onPress={handleSaveLessonOffline}
            style={[
              styles.doneBtn,
              {
                backgroundColor: lessonSavedOffline ? colors.primarySoft : colors.surfaceMuted,
                borderColor: lessonSavedOffline ? colors.primary : colors.border,
              },
            ]}
          >
            <Ionicons
              name={lessonSavedOffline ? 'cloud-done' : 'cloud-download-outline'}
              size={17}
              color={lessonSavedOffline ? colors.primary : colors.textSecondary}
            />
            <Text style={{ color: lessonSavedOffline ? colors.primary : colors.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
              {lessonDownloadPct !== undefined
                ? `${lessonDownloadPct}%`
                : lessonSavedOffline
                  ? 'Offline'
                  : 'Save'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            disabled={togglingDone}
            onPress={handleToggleComplete}
            style={[
              styles.doneBtn,
              {
                backgroundColor: isDone ? colors.emeraldSoft : colors.surfaceMuted,
                borderColor: isDone ? colors.emerald : colors.border,
              },
            ]}
          >
            <Ionicons
              name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
              size={18}
              color={isDone ? colors.emerald : colors.textMuted}
            />
            <Text style={{ color: isDone ? colors.emerald : colors.textSecondary, fontSize: 12, fontWeight: '800' }}>
              {isDone ? 'Done' : 'Complete'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Sub Tabs */}
      <View style={[styles.tabRow, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {[
          { key: 'lessons', label: 'Playlist' },
          { key: 'materials', label: `Materials (${lesson?.attachments?.length || 0})` },
          { key: 'qa', label: `Q&A (${comments.length})` },
        ].map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setActiveTab(t.key as any)}
              style={[
                styles.tabBtn,
                active && { borderBottomColor: colors.primary, borderBottomWidth: 2.5 },
              ]}
            >
              <Text style={[styles.tabText, { color: active ? colors.primary : colors.textMuted }]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Tab Content */}
      <ScrollView contentContainerStyle={styles.body}>
        {activeTab === 'lessons' &&
          sections.map((sec) => (
            <View key={sec.id} style={[styles.secCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.secTitle, { color: colors.text }]}>{sec.title}</Text>
              {(sec.lessons || []).map((item) => {
                const isCurrent = lesson?.id === item.id;
                const itemDone = completedIds.includes(item.id);
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => setCurrentLessonId(String(item.id))}
                    style={[
                      styles.playlistRow,
                      {
                        borderTopColor: colors.border,
                        backgroundColor: isCurrent ? colors.primarySoft : 'transparent',
                      },
                    ]}
                  >
                    <Ionicons
                      name={itemDone ? 'checkmark-circle' : isCurrent ? 'play-circle' : 'play-circle-outline'}
                      size={19}
                      color={itemDone ? colors.emerald : isCurrent ? colors.primary : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.playlistTitle,
                        { color: isCurrent ? colors.primary : colors.text },
                      ]}
                      numberOfLines={2}
                    >
                      {item.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}

        {activeTab === 'materials' && (
          <View style={{ gap: 10 }}>
            {!lesson?.attachments || lesson.attachments.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 24 }}>
                No lecture sheets or attachments for this lesson.
              </Text>
            ) : (
              lesson.attachments.map((att) => {
                const attKey = `attachment:${att.id}`;
                const attSaved = isDownloaded(attKey);
                const attPct = progressMap[attKey];
                return (
                  <View
                    key={att.id}
                    style={[styles.attCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    <TouchableOpacity
                      onPress={() => handleOpenAttachment(att.id, att.file_name, att.file_type)}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                    >
                      <Ionicons name="document-attach-outline" size={22} color={colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.attName, { color: colors.text }]} numberOfLines={1}>
                          {att.file_name}
                        </Text>
                        <Text style={{ color: attSaved ? colors.emerald : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                          {attSaved ? 'SAVED OFFLINE • TAP TO OPEN' : att.file_type.toUpperCase()}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {!attSaved && !att.file_path.startsWith('http') && (
                      <TouchableOpacity
                        disabled={attPct !== undefined}
                        onPress={() => handleSaveMaterialOffline(att.id, att.file_name, att.file_type)}
                        style={[styles.doneBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
                      >
                        <Ionicons name="cloud-download-outline" size={16} color={colors.primary} />
                        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
                          {attPct !== undefined ? `${attPct}%` : 'Offline'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}

        {activeTab === 'qa' && (
          <View style={{ gap: 12 }}>
            <View style={styles.commentComposer}>
              <TextInput
                value={newComment}
                onChangeText={setNewComment}
                placeholder="Ask a doubt about this class..."
                placeholderTextColor={colors.textMuted}
                multiline
                style={[
                  styles.commentInput,
                  { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              />
              <TouchableOpacity
                disabled={postingComment || !newComment.trim()}
                onPress={handlePostComment}
                style={[styles.sendBtn, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="send" size={16} color="#fff" />
              </TouchableOpacity>
            </View>

            {comments.map((c) => (
              <View key={c.id} style={[styles.commentCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.commentAuthor, { color: colors.text }]}>
                  {c.user?.name || 'Student'}
                </Text>
                <Text style={[styles.commentBody, { color: colors.textSecondary }]}>{c.content}</Text>
                {(c.replies || []).map((rep) => (
                  <View key={rep.id} style={[styles.replyBox, { backgroundColor: colors.surfaceMuted }]}>
                    <Text style={[styles.replyAuthor, { color: colors.primary }]}>
                      {rep.user?.name || 'Mentor'}
                    </Text>
                    <Text style={[styles.commentBody, { color: colors.textSecondary }]}>{rep.content}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  playerBox: { width: '100%', height: VIDEO_HEIGHT, backgroundColor: '#000' },
  playerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  playerMsg: { color: '#cbd5e1', fontSize: 13, textAlign: 'center' },
  webview: { flex: 1, backgroundColor: '#000' },
  titleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  lessonHeading: { fontSize: 15.5, fontWeight: '800' },
  sectionSub: { fontSize: 12, marginTop: 2 },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  tabRow: { flexDirection: 'row', borderBottomWidth: 1 },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabText: { fontSize: 12.5, fontWeight: '800' },
  body: { padding: 14, gap: 12, paddingBottom: 36 },
  secCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  secTitle: { fontSize: 13.5, fontWeight: '800', padding: 12 },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  playlistTitle: { flex: 1, fontSize: 13, fontWeight: '600' },
  attCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  attName: { fontSize: 13.5, fontWeight: '700' },
  commentComposer: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  commentInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  sendBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  commentCard: { borderRadius: 14, borderWidth: 1, padding: 13, gap: 6 },
  commentAuthor: { fontSize: 13, fontWeight: '800' },
  commentBody: { fontSize: 13, lineHeight: 19 },
  replyBox: { borderRadius: 10, padding: 10, marginTop: 4, gap: 3 },
  replyAuthor: { fontSize: 12, fontWeight: '800' },
});
