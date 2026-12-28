SHELL := /bin/bash
.DEFAULT_GOAL := help
.NOTPARALLEL:
.PHONY: notifications help local check alerts bootstrap init plan up access down rebuild
help:
	@echo "make local | check | alerts | bootstrap | plan | up | access | down | rebuild"
local:
	bash ci/local.sh
check:
	python3 ci/check.py
notifications:
	python3 ci/notifications.py
alerts:
	python3 ci/alerts.py
bootstrap init plan up down rebuild:
	bash ci/cloud.sh $@
access:
	bash ci/access.sh
