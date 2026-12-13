#!/usr/bin/env bash
set +x
set -eu
[[ ${SN_INSTANCE_URL:?} =~ ^(https://dev[0-9]+\.service-now\.com)(/.*)?$ ]] || exit 2
export SN_SDK_INSTANCE_URL="${BASH_REMATCH[1]}"
export SN_SDK_USER="${SN_USERNAME:?}" SN_SDK_USER_PWD="${SN_PASSWORD:?}"
export SN_SDK_NODE_ENV=SN_SDK_CI_INSTALL SN_SDK_AUTH_TYPE=basic
export NODE_USE_ENV_PROXY=1
