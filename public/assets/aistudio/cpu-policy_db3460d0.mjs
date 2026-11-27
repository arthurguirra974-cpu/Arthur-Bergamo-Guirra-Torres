// Exclude forced processor performance from supplied packs; keep originals intact.
export function isCpuForcingCommand(command){const line=command.trim().replace(/^@/,'');if(/^(rem\b|::|echo\b)/i.test(line))return false;
 if(/^powercfg\b/i.test(line)&&/(?:[-/]setactive|[-/]duplicatescheme|sub_processor|54533251|PROCTHROTTLE|IDLEDISABLE|CPMINCORES|CPMAXCORES)/i.test(line))return true;
 if(/^bcdedit\b/i.test(line)&&/disabledynamictick|useplatformtick|useplatformclock|tscsyncpolicy|x2apicpolicy|uselegacyapicmode|onecpu|numproc/i.test(line))return true;
 if(/^wmic\s+process\b/i.test(line)&&/setpriority|setaffinity/i.test(line))return true;
 if(/^reg(?:\.exe)?\s+(?:add|delete)\b/i.test(line)&&/\\Control\\Processor(?:\\|"|\s)|PowerThrottlingOff|CpuPriorityClass|Win32PrioritySeparation|IRQ\d+Priority|DisableDynamicTick|CoalescingTimerInterval|GlobalTimerResolution|\\kernel"?\s+\/v\s+"?PriorityControl/i.test(line))return true;
 return false;}
