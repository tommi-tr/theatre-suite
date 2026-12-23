// Temporary: how late a 25 ms sleep wakes up on the Mac of the CI, with the ways of asking for precision.
#include <mach/mach.h>
#include <mach/mach_time.h>
#include <pthread.h>
#include <pthread/qos.h>
#include <stdio.h>
#include <time.h>
#include <dispatch/dispatch.h>
static double now(void) { return clock_gettime_nsec_np(CLOCK_UPTIME_RAW) / 1e6; }
static void run(const char *name, int how) {
  double worst = 0, sum = 0; int n = 60;
  dispatch_semaphore_t s = dispatch_semaphore_create(0);
  mach_timebase_info_data_t tb; mach_timebase_info(&tb);
  for (int i = 0; i < n; i++) {
    double a = now();
    if (how == 0) { struct timespec t = {0, 25000000}; nanosleep(&t, 0); }
    if (how == 1) dispatch_semaphore_wait(s, dispatch_time(DISPATCH_TIME_NOW, 25000000));
    if (how == 2) mach_wait_until(mach_absolute_time() + 25000000ull * tb.denom / tb.numer);
    double late = now() - a - 25; sum += late; if (late > worst) worst = late;
  }
  printf("%-28s mean late %6.2f ms, worst %6.2f ms\n", name, sum / n, worst); fflush(stdout);
}
static void all(const char *label) {
  char b[80];
  snprintf(b, 80, "%s nanosleep", label); run(b, 0);
  snprintf(b, 80, "%s semaphore", label); run(b, 1);
  snprintf(b, 80, "%s mach_wait_until", label); run(b, 2);
}
static void *thread(void *arg) {
  int k = (int)(long)arg;
  if (k == 0) all("default");
  if (k == 1) { pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0); all("interactive"); }
  if (k == 2) {
    mach_timebase_info_data_t tb; mach_timebase_info(&tb);
    double ms = 1e6 * tb.denom / tb.numer;
    thread_time_constraint_policy_data_t p = {(uint32_t)(25 * ms), (uint32_t)(1 * ms), (uint32_t)(5 * ms), 1};
    int r = thread_policy_set(pthread_mach_thread_np(pthread_self()), THREAD_TIME_CONSTRAINT_POLICY, (thread_policy_t)&p, THREAD_TIME_CONSTRAINT_POLICY_COUNT);
    printf("time constraint: %d\n", r); all("real time");
  }
  return 0;
}
int main(void) { for (long k = 0; k < 3; k++) { pthread_t t; pthread_create(&t, 0, thread, (void *)k); pthread_join(t, 0); } }
