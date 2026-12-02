#include <libproc.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/resource.h>

int main(int argc, char **argv) {
  for (int index = 1; index < argc; index++) {
    int pid = atoi(argv[index]);
    struct rusage_info_v4 usage = {0};
    if (pid > 0 && proc_pid_rusage(pid, RUSAGE_INFO_V4, (rusage_info_t *)&usage) == 0) {
      printf("%d %llu %llu\n", pid, usage.ri_phys_footprint, usage.ri_resident_size);
    }
  }
  return 0;
}
