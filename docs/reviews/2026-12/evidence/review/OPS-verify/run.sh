cd "$(dirname "$0")"; HERE=$PWD
t(){ s=$(date +%s); ROOT=$2 node $HERE/../OPS/suite.mjs > $1.log 2>&1; echo "$1 exit=$? $(( $(date +%s)-s ))s $(grep 'checks passed' $1.log)" >> out.txt; }
rm -f out.txt
(s=$(date +%s); node $PLUMBLINE/tests/acceptance.mjs > inplace.log 2>&1; echo "inplace exit=$? $(( $(date +%s)-s ))s $(grep 'checks passed' inplace.log)" >> out.txt; t step $HERE/../OPS/mut/step-root-only; t page-error $HERE/../OPS/mut/page-error) &
(t up $HERE/up; t no-rollback $HERE/../OPS/mut/no-rollback; t save-dead $HERE/../OPS/mut/save-dead) &
wait
cd $HERE/../OPS; node probe.mjs > $HERE/probe.txt 2>&1
