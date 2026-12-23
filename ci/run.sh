#!/bin/bash
# runs on the macOS runner
O=/tmp/out; mkdir -p $O; cd "$GITHUB_WORKSPACE"
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1
limit() { local t=$1; shift; "$@" & local p=$!; ( sleep $t; kill -9 $p 2>/dev/null ) & local k=$!; wait $p; kill $k 2>/dev/null; }
limit 200 brew install --cask blackhole-2ch > $O/brew.txt 2>&1
limit 200 brew install --cask blackhole-16ch >> $O/brew.txt 2>&1
limit 240 brew install --cask vlc >> $O/brew.txt 2>&1
limit 240 brew install --cask spotify >> $O/brew.txt 2>&1
xattr -dr com.apple.quarantine /Applications/VLC.app /Applications/Spotify.app "/Applications/Google Chrome.app" 2>/dev/null; sudo xattr -dr com.apple.quarantine /Applications/VLC.app /Applications/Spotify.app "/Applications/Google Chrome.app" 2>/dev/null
sudo killall coreaudiod; sleep 4
grant() { for db in "$HOME/Library/Application Support/com.apple.TCC/TCC.db" "/Library/Application Support/com.apple.TCC/TCC.db"; do sudo sqlite3 "$db" "INSERT OR REPLACE INTO access (service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier_type,indirect_object_identifier,flags) VALUES ('$1','it.theatresuite.rhprobe',0,2,3,1,0,'UNUSED',0)"; done; sudo killall tccd; sleep 1; }
for a in VLC Spotify; do limit 40 sdef /Applications/$a.app > $O/sdef-$a.xml 2>&1; done
sdef "/System/Applications/QuickTime Player.app" > $O/sdef-QuickTime.xml 2>&1; sdef /System/Applications/Music.app > $O/sdef-Music.xml 2>&1
python3 - <<'P'
import wave,struct,math
for name,k in (("/tmp/tone.wav",1),("/tmp/tone2.wav",2)):
    w=wave.open(name,"wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000)
    n=48000*(300 if k==1 else 20)
    t=[ (int(16383*math.sin(2*math.pi*1000*k*i/48000)), int(8191*math.sin(2*math.pi*500*k*i/48000))) for i in range(48000)]
    b=b"".join(struct.pack("<hh",*x) for x in t)
    w.writeframes(b*(n//48000)); w.close()
P
echo '<title>Tone page</title><audio autoplay loop src="tone.wav"></audio>' > /tmp/tone.html
(cd ci/rhprobe && cargo build > $O/build.txt 2>&1) || { tail -60 $O/build.txt; exit 1; }
A=/tmp/rhprobe.app; mkdir -p $A/Contents/MacOS; cp ci/rhprobe/Info.plist $A/Contents/; cp ci/rhprobe/target/debug/rhprobe $A/Contents/MacOS/; codesign -s - --force $A >> $O/build.txt 2>&1
for s in kTCCServiceMicrophone kTCCServiceSystemPolicyAllFiles; do for db in "$HOME/Library/Application Support/com.apple.TCC/TCC.db" "/Library/Application Support/com.apple.TCC/TCC.db"; do
 sudo sqlite3 "$db" "INSERT OR REPLACE INTO access (service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier_type,indirect_object_identifier,flags) VALUES ('$s','it.theatresuite.rhprobe',0,2,3,1,0,'UNUSED',0)"; done; done
sudo killall tccd; sleep 1
go() { local t=$1; shift; open -n -g $A --args "$@"; for i in $(seq 1 $t); do sleep 1; pgrep -x rhprobe >/dev/null || return 0; done; echo "TIMEOUT $*" >> $O/timeouts.txt; sample rhprobe 1 -file $O/sample-$1.txt >/dev/null 2>&1; screencapture -x $O/screen-$1.png; pkill -9 -x rhprobe; }
for m in ${MODES:-prompt grant kill players browsers tone}; do
 if [ $m = grant ]; then grant kTCCServiceAudioCapture; continue; fi
 if [ $m = kill ]; then
  afplay /tmp/tone.wav & AP=$!; sleep 1
  open -n -g $A --args hold $O/kill.txt; sleep 9
  # a second copy only listens
  open -n -g $A --args cap $O/kill.txt 1; sleep 4
  P=$(pgrep -x rhprobe | head -1); echo "kill -9 $P ($(date +%s))" >> $O/kill.txt; kill -9 $P; sleep 1
  go 20 cap $O/kill.txt 1
  cat /tmp/rh-journal.json >> $O/kill.txt
  go 20 journal $O/kill.txt
  kill $AP
 else go ${LIMIT:-200} $m $O/$m.txt; pkill -x afplay; fi
done
log show --last 25m --predicate 'process == "tccd" AND eventMessage CONTAINS "rhprobe"' --style compact 2>/dev/null | grep -i "audiocapture\|appleevents" | tail -60 > $O/tccd.txt
ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep rhprobe > $O/crashes.txt; cp ~/Library/Logs/DiagnosticReports/rhprobe* $O/ 2>/dev/null
pkill -x VLC; pkill -x Spotify; exit 0
