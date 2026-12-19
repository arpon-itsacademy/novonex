export interface DurationParts {
    hours: number;
    minutes: number;
    seconds: number;
}

export const getLessonDurationParts = (
    durationSeconds?: number | null,
    durationMinutes?: number | null
): DurationParts => {
    const totalSeconds =
        durationSeconds !== null && durationSeconds !== undefined && !Number.isNaN(Number(durationSeconds))
            ? Math.max(0, Math.floor(Number(durationSeconds)))
            : Math.max(0, Math.floor((Number(durationMinutes) || 0) * 60));

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return { hours, minutes, seconds };
};

export const formatLessonDuration = (
    durationSeconds?: number | null,
    durationMinutes?: number | null
): string => {
    const { hours, minutes, seconds } = getLessonDurationParts(durationSeconds, durationMinutes);
    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    return `${hh}h ${mm}m ${ss}s`;
};
