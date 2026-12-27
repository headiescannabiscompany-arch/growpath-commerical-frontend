type EnrollmentReply = {
  enrolled?: boolean;
  isEnrolled?: boolean;
  enrollmentConflict?: boolean;
};

// Payment can return both aliases. The enrollment endpoint only returns enrolled.
// Missing replies do not vote against a known status.
export function enrollmentDisagrees(...replies: (EnrollmentReply | null | undefined)[]) {
  const yes = replies.some((row) => row?.enrolled === true || row?.isEnrolled === true);
  const no = replies.some((row) => row?.enrolled === false || row?.isEnrolled === false);
  return (yes && no) || replies.some((row) => row?.enrollmentConflict === true);
}

export function mergeCourseEnrollment(
  payment: EnrollmentReply | null | undefined,
  status: EnrollmentReply | null | undefined
) {
  const merged = { ...payment, ...status };
  if (enrollmentDisagrees(payment, status)) {
    return { ...merged, enrolled: false, isEnrolled: false, enrollmentConflict: true };
  }
  return merged;
}
