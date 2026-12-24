import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Dimensions,
  Platform,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { SITE_URL } from '../api/client';

const VIDEO_HEIGHT = Math.round((Dimensions.get('window').width * 9) / 16);

const MOBILE_CHROME_UA =
  Platform.OS === 'android'
    ? 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
    : 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

interface Props {
  videoUrl?: string | null;
  vdoEmbedUrl?: string | null;
  offlineUri?: string | null;
  loading?: boolean;
  loadingLabel?: string;
  error?: string | null;
}

function extractIframeSrc(raw: string): string | null {
  const m = raw.match(/src\s*=\s*["']([^"']+)["']/i);
  return m ? m[1] : null;
}

function extractYouTubeId(raw: string): string | null {
  const m = raw.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/|live\/|v\/))([a-zA-Z0-9_-]{11})/i
  );
  return m ? m[1] : null;
}

function extractVimeoId(raw: string): string | null {
  const m = raw.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  return m ? m[1] : null;
}

const NativeExoPlayer: React.FC<{ uri: string }> = ({ uri }) => {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={styles.fill}
      nativeControls
      allowsPictureInPicture
      contentFit="contain"
    />
  );
};

export const NativeVideoPlayer: React.FC<Props> = ({
  videoUrl,
  vdoEmbedUrl,
  offlineUri,
  loading = false,
  loadingLabel = 'Loading video...',
  error = null,
}) => {
  const [webLoading, setWebLoading] = useState(true);
  const [webError, setWebError] = useState<string | null>(null);

  const resolved = useMemo(() => {
    // 1. Offline local file or direct MP4/HLS stream → TRUE native ExoPlayer/AVPlayer
    if (offlineUri) {
      return { mode: 'native' as const, uri: offlineUri };
    }

    // 2. VdoCipher DRM embed URL (direct URI, NOT nested HTML iframe so Android Widevine works!)
    if (vdoEmbedUrl) {
      const clean = vdoEmbedUrl.trim();
      const directUri = clean.startsWith('<iframe') ? extractIframeSrc(clean) : clean;
      if (directUri) {
        return { mode: 'webview_uri' as const, uri: directUri, isDrm: true };
      }
    }

    if (!videoUrl || !videoUrl.trim()) {
      return { mode: 'empty' as const };
    }

    const raw = videoUrl.trim();

    // 3. Direct MP4 / M3U8 / WebM URL → TRUE native ExoPlayer/AVPlayer
    if (
      /^https?:\/\/.+\.(mp4|m3u8|webm|m4v)(\?|$)/i.test(raw) ||
      raw.startsWith('file://')
    ) {
      return { mode: 'native' as const, uri: raw };
    }

    // 4. YouTube → direct embed URI with Referer header (fixes Android Error 150/153!)
    const ytId = extractYouTubeId(raw);
    if (ytId) {
      return {
        mode: 'webview_uri' as const,
        uri: `https://www.youtube.com/embed/${ytId}?playsinline=1&rel=0&modestbranding=1&fs=1&enablejsapi=1&origin=${encodeURIComponent(SITE_URL)}`,
        isDrm: false,
      };
    }

    // 5. Vimeo
    const vimeoId = extractVimeoId(raw);
    if (vimeoId) {
      return {
        mode: 'webview_uri' as const,
        uri: `https://player.vimeo.com/video/${vimeoId}?playsinline=1&badge=0`,
        isDrm: false,
      };
    }

    // 6. Google Drive preview link
    const driveMatch = raw.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch) {
      return {
        mode: 'webview_uri' as const,
        uri: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
        isDrm: false,
      };
    }

    // 7. Raw iframe tag → extract direct src URL
    if (raw.startsWith('<iframe')) {
      const src = extractIframeSrc(raw);
      if (src) {
        return { mode: 'webview_uri' as const, uri: src, isDrm: src.includes('vdocipher') };
      }
    }

    // 8. Any other HTTPS player URL (Bunny, Cloudflare Stream, etc.)
    if (/^https?:\/\//i.test(raw)) {
      return { mode: 'webview_uri' as const, uri: raw, isDrm: raw.includes('vdocipher') };
    }

    return { mode: 'empty' as const };
  }, [offlineUri, vdoEmbedUrl, videoUrl]);

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#38bdf8" />
          <Text style={styles.msg}>{loadingLabel}</Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <View style={styles.center}>
          <Ionicons name="alert-circle" size={32} color="#fb7185" />
          <Text style={styles.msg}>{error}</Text>
        </View>
      </View>
    );
  }

  if (resolved.mode === 'empty') {
    return (
      <View style={styles.container}>
        <View style={styles.center}>
          <Ionicons name="videocam-off-outline" size={34} color="#64748b" />
          <Text style={styles.msg}>No video attached to this lesson.</Text>
        </View>
      </View>
    );
  }

  if (resolved.mode === 'native') {
    return (
      <View style={styles.container}>
        <NativeExoPlayer key={resolved.uri} uri={resolved.uri} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebView
        key={resolved.uri}
        source={{
          uri: resolved.uri,
          headers: {
            Referer: `${SITE_URL}/`,
          },
        }}
        originWhitelist={['*']}
        userAgent={MOBILE_CHROME_UA}
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        allowsProtectedMedia
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        mixedContentMode="always"
        setSupportMultipleWindows={false}
        onLoadStart={() => {
          setWebLoading(true);
          setWebError(null);
        }}
        onLoadEnd={() => setWebLoading(false)}
        onError={(e) => {
          setWebLoading(false);
          setWebError(e.nativeEvent?.description || 'Video stream failed to load.');
        }}
        style={styles.fill}
      />

      {webLoading && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="#38bdf8" />
        </View>
      )}

      {webError && (
        <View style={styles.errorOverlay}>
          <Ionicons name="warning-outline" size={28} color="#fbbf24" />
          <Text style={styles.msg}>{webError}</Text>
          <TouchableOpacity
            onPress={() => WebBrowser.openBrowserAsync(resolved.uri)}
            style={styles.fallbackBtn}
          >
            <Ionicons name="open-outline" size={15} color="#fff" />
            <Text style={styles.fallbackText}>Open in Fullscreen Player</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Subtle external/fullscreen fallback button for DRM devices */}
      {!webError && resolved.isDrm && (
        <TouchableOpacity
          onPress={() => WebBrowser.openBrowserAsync(resolved.uri)}
          style={styles.extPill}
          activeOpacity={0.85}
        >
          <Ionicons name="expand-outline" size={13} color="#e2e8f0" />
          <Text style={styles.extPillText}>Fullscreen</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: VIDEO_HEIGHT,
    backgroundColor: '#000000',
    position: 'relative',
  },
  fill: {
    flex: 1,
    backgroundColor: '#000000',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
  },
  msg: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2,6,23,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  fallbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0284c7',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    marginTop: 4,
  },
  fallbackText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  extPill: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  extPillText: {
    color: '#e2e8f0',
    fontSize: 10.5,
    fontWeight: '700',
  },
});
